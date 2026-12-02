package com.swiftdrop.integration.notification.service;

import com.swiftdrop.common.EventEnvelope;
import com.swiftdrop.integration.notification.channel.EmailChannel;
import com.swiftdrop.integration.notification.channel.NotificationMessage;
import com.swiftdrop.integration.notification.channel.SmsChannel;
import com.swiftdrop.integration.notification.client.AuthContactClient;
import com.swiftdrop.integration.notification.client.ContactResolutionException;
import com.swiftdrop.integration.notification.dto.NotificationDto;
import com.swiftdrop.integration.notification.dto.NotificationPageResponse;
import com.swiftdrop.integration.notification.dto.UserContactDto;
import com.swiftdrop.integration.notification.dto.UserRegisteredEvent;
import com.swiftdrop.integration.notification.model.NotificationLogEntity;
import com.swiftdrop.integration.notification.model.NotificationProcessedEventEntity;
import com.swiftdrop.integration.notification.model.NotificationProcessedEventId;
import com.swiftdrop.integration.notification.repository.NotificationLogRepository;
import com.swiftdrop.integration.notification.repository.NotificationProcessedEventRepository;
import com.swiftdrop.integration.notification.template.NotificationTemplateEngine;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    public static final String CONSUMER_GROUP = "integration-notification";

    private final NotificationLogRepository notificationLogRepository;
    private final NotificationProcessedEventRepository processedEventRepository;
    private final AuthContactClient authContactClient;
    private final NotificationTemplateEngine templateEngine;
    private final EmailChannel emailChannel;
    private final SmsChannel smsChannel;

    public NotificationService(
            NotificationLogRepository notificationLogRepository,
            NotificationProcessedEventRepository processedEventRepository,
            AuthContactClient authContactClient,
            NotificationTemplateEngine templateEngine,
            EmailChannel emailChannel,
            SmsChannel smsChannel) {
        this.notificationLogRepository = notificationLogRepository;
        this.processedEventRepository = processedEventRepository;
        this.authContactClient = authContactClient;
        this.templateEngine = templateEngine;
        this.emailChannel = emailChannel;
        this.smsChannel = smsChannel;
    }

    @Transactional
    public void processParcelEvent(EventEnvelope event) {
        if (event == null || event.eventId() == null) {
            log.warn("Received empty event or event without eventId");
            return;
        }

        UUID eventUuid;
        try {
            eventUuid = UUID.fromString(event.eventId());
        } catch (IllegalArgumentException e) {
            log.warn("Invalid eventId UUID: {}", event.eventId());
            return;
        }

        // 1. Consumer-scoped idempotency check by eventId
        if (processedEventRepository.existsById(new NotificationProcessedEventId(eventUuid, CONSUMER_GROUP))) {
            log.info("Event {} already processed by group {}, skipping duplicate", event.eventId(), CONSUMER_GROUP);
            return;
        }

        // 2. Out-of-order check: ignore stale events using sequence per ADR 005 and design note
        if (event.parcelId() != null && event.sequence() != null) {
            Optional<Long> maxSeq = notificationLogRepository.findMaxSequenceByParcelId(event.parcelId());
            if (maxSeq.isPresent() && event.sequence() <= maxSeq.get()) {
                log.info("Stale event {} for parcel {} (seq {} <= max observed seq {}), ignoring",
                        event.eventId(), event.parcelId(), event.sequence(), maxSeq.get());
                processedEventRepository.save(new NotificationProcessedEventEntity(eventUuid, CONSUMER_GROUP, Instant.now()));
                return;
            }
        }

        // 3. User contact resolution
        String customerId = event.customerId();
        if (customerId == null || customerId.isBlank()) {
            log.warn("Event {} has no customerId; cannot resolve recipient", event.eventId());
            processedEventRepository.save(new NotificationProcessedEventEntity(eventUuid, CONSUMER_GROUP, Instant.now()));
            return;
        }

        // An empty result means auth-service has no such user (404). Retrying cannot fix that, so keep the
        // in-app notification and skip email/SMS. Transient failures (timeouts, 5xx) still throw and retry.
        Optional<UserContactDto> contactOpt = authContactClient.getContact(customerId);
        UserContactDto contact = contactOpt.orElse(null);
        if (contact == null) {
            log.warn("No contact found for customer {} (event {}); storing in-app notification only",
                    customerId, event.eventId());
        }

        // 4. Render template
        NotificationTemplateEngine.RenderedTemplate rendered =
                templateEngine.render(event, resolveCourierName(event));

        // 5. Store IN_APP notification (so the notification bell can display it)
        String inAppId = "notif-" + UUID.randomUUID();
        NotificationLogEntity inAppLog = new NotificationLogEntity(
                inAppId,
                event.eventId(),
                customerId,
                event.parcelId(),
                event.trackingNumber(),
                "IN_APP",
                customerId,
                rendered.subject(),
                rendered.body(),
                false,
                null,
                event.sequence(),
                Instant.now(),
                Instant.now()
        );
        notificationLogRepository.save(inAppLog);

        // 6. Send and store EMAIL notification
        if (contact != null && contact.email() != null && !contact.email().isBlank()) {
            if (!emailChannel.isConfigured()) {
                log.warn("JavaMailSender is not configured; skipping email notification for customer {}", customerId);
            } else {
                String emailId = "email-" + UUID.randomUUID();
                NotificationMessage emailMessage = new NotificationMessage(
                        emailId,
                        event.eventId(),
                        customerId,
                        event.parcelId(),
                        event.trackingNumber(),
                        contact.email(),
                        rendered.subject(),
                        rendered.emailBody(),
                        rendered.emailHtmlBody(),
                        event.sequence(),
                        Instant.now()
                );

                emailChannel.send(emailMessage);

                NotificationLogEntity emailLog = new NotificationLogEntity(
                        emailId,
                        event.eventId(),
                        customerId,
                        event.parcelId(),
                        event.trackingNumber(),
                        "EMAIL",
                        contact.email(),
                        rendered.subject(),
                        rendered.emailBody(),
                        false,
                        null,
                        event.sequence(),
                        Instant.now(),
                        Instant.now()
                );
                notificationLogRepository.save(emailLog);
            }
        }

        // 7. Dispatch SMS if phone number available
        if (contact != null && contact.phoneNumber() != null && !contact.phoneNumber().isBlank()) {
            NotificationMessage smsMessage = new NotificationMessage(
                    "sms-" + UUID.randomUUID(),
                    event.eventId(),
                    customerId,
                    event.parcelId(),
                    event.trackingNumber(),
                    contact.phoneNumber(),
                    rendered.subject(),
                    rendered.body(),
                    event.sequence(),
                    Instant.now()
            );
            smsChannel.send(smsMessage);
        }

        // 8. Commit processed event record
        processedEventRepository.save(new NotificationProcessedEventEntity(eventUuid, CONSUMER_GROUP, Instant.now()));
    }

    /**
     * Retained for callers compiled against the original status-change method.
     */
    @Transactional
    public void processStatusChangeEvent(EventEnvelope event) {
        processParcelEvent(event);
    }

    @Transactional
    public void processUserRegisteredEvent(UserRegisteredEvent event) {
        if (event == null || event.eventId() == null || event.userId() == null || event.userId().isBlank()) {
            log.warn("Received user.registered.v1 event without eventId or userId");
            return;
        }

        UUID eventUuid;
        try {
            eventUuid = UUID.fromString(event.eventId());
        } catch (IllegalArgumentException e) {
            log.warn("Invalid user.registered.v1 eventId UUID: {}", event.eventId());
            return;
        }

        NotificationProcessedEventId processedId =
                new NotificationProcessedEventId(eventUuid, CONSUMER_GROUP);
        if (processedEventRepository.existsById(processedId)) {
            log.info("Event {} already processed by group {}, skipping duplicate",
                    event.eventId(), CONSUMER_GROUP);
            return;
        }

        NotificationTemplateEngine.RenderedTemplate rendered = templateEngine.render(event);
        Instant now = Instant.now();

        notificationLogRepository.save(new NotificationLogEntity(
                "notif-" + UUID.randomUUID(),
                event.eventId(),
                event.userId(),
                null,
                null,
                "IN_APP",
                event.userId(),
                rendered.subject(),
                rendered.body(),
                false,
                null,
                null,
                now,
                now
        ));

        if (event.email() != null && !event.email().isBlank() && emailChannel.isConfigured()) {
            String emailId = "email-" + UUID.randomUUID();
            emailChannel.send(new NotificationMessage(
                    emailId,
                    event.eventId(),
                    event.userId(),
                    null,
                    null,
                    event.email(),
                    rendered.subject(),
                    rendered.emailBody(),
                    rendered.emailHtmlBody(),
                    null,
                    now
            ));
            notificationLogRepository.save(new NotificationLogEntity(
                    emailId,
                    event.eventId(),
                    event.userId(),
                    null,
                    null,
                    "EMAIL",
                    event.email(),
                    rendered.subject(),
                    rendered.emailBody(),
                    false,
                    null,
                    null,
                    now,
                    now
            ));
        } else if (event.email() == null || event.email().isBlank()) {
            log.warn("User {} has no email; skipping welcome email", event.userId());
        } else {
            log.warn("JavaMailSender is not configured; skipping welcome email for user {}", event.userId());
        }

        if (event.phoneNumber() != null && !event.phoneNumber().isBlank()) {
            smsChannel.send(new NotificationMessage(
                    "sms-" + UUID.randomUUID(),
                    event.eventId(),
                    event.userId(),
                    null,
                    null,
                    event.phoneNumber(),
                    rendered.subject(),
                    rendered.body(),
                    null,
                    now
            ));
        }

        processedEventRepository.save(
                new NotificationProcessedEventEntity(eventUuid, CONSUMER_GROUP, now));
    }

    @Transactional(readOnly = true)
    public NotificationPageResponse getNotifications(String userId, int page, int size, boolean unreadOnly) {
        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100));

        Page<NotificationLogEntity> logPage = unreadOnly
                ? notificationLogRepository.findByUserIdAndChannelAndReadFalseOrderByCreatedAtDesc(userId, "IN_APP", pageable)
                : notificationLogRepository.findByUserIdAndChannelOrderByCreatedAtDesc(userId, "IN_APP", pageable);

        long unreadCount = notificationLogRepository.countByUserIdAndChannelAndReadFalse(userId, "IN_APP");

        List<NotificationDto> dtoList = logPage.getContent().stream()
                .map(this::toDto)
                .toList();

        return new NotificationPageResponse(dtoList, logPage.getTotalElements(), unreadCount);
    }

    @Transactional
    public NotificationDto markAsRead(String id, String userId) {
        NotificationLogEntity entity = notificationLogRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new NotificationNotFoundException("Notification not found with id: " + id));

        if (!entity.isRead()) {
            entity.setRead(true);
            entity.setReadAt(Instant.now());
            notificationLogRepository.save(entity);
        }

        return toDto(entity);
    }

    private NotificationDto toDto(NotificationLogEntity entity) {
        return new NotificationDto(
                entity.getId(),
                entity.getTitle(),
                entity.getContent(),
                entity.getChannel(),
                entity.getParcelId(),
                entity.getTrackingNumber(),
                entity.isRead(),
                entity.getCreatedAt()
        );
    }

    private String resolveCourierName(EventEnvelope event) {
        String courierId = event.courierId();
        if (courierId == null || courierId.isBlank()) {
            return null;
        }

        try {
            return authContactClient.getContact(courierId)
                    .filter(contact -> contact.role() != null
                            && "COURIER".equalsIgnoreCase(contact.role().trim()))
                    .map(UserContactDto::fullName)
                    .filter(name -> name != null && !name.isBlank())
                    .orElse(null);
        } catch (ContactResolutionException exception) {
            log.warn("Unable to resolve courier name for notification event {}; omitting courier detail",
                    event.eventId());
            return null;
        }
    }
}
