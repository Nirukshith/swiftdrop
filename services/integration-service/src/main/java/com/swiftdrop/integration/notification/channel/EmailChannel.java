package com.swiftdrop.integration.notification.channel;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

@Component
public class EmailChannel implements NotificationChannel {

    private static final Logger log = LoggerFactory.getLogger(EmailChannel.class);
    private static final String DEFAULT_SENDER = "no-reply@swiftdrop.com";

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String senderEmail;

    public EmailChannel(ObjectProvider<JavaMailSender> mailSenderProvider) {
        this(mailSenderProvider, "");
    }

    @org.springframework.beans.factory.annotation.Autowired
    public EmailChannel(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${swiftdrop.mail.from:${spring.mail.username:}}") String configuredSender) {
        this.mailSenderProvider = mailSenderProvider;
        this.senderEmail = configuredSender == null || configuredSender.isBlank()
                ? DEFAULT_SENDER
                : configuredSender.trim();
    }

    @Override
    public String getChannelType() {
        return "EMAIL";
    }

    public boolean isConfigured() {
        return mailSenderProvider.getIfAvailable() != null;
    }

    @Override
    public void send(NotificationMessage message) {
        if (message.recipientTarget() == null || message.recipientTarget().isBlank()) {
            log.warn("Cannot send email: recipientTarget is empty for notification {}", message.id());
            return;
        }

        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            log.warn("JavaMailSender is not configured in this environment. Skipping email dispatch for notification {}", message.id());
            return;
        }

        SimpleMailMessage mailMessage = new SimpleMailMessage();
        mailMessage.setFrom(senderEmail);
        mailMessage.setTo(message.recipientTarget());
        mailMessage.setSubject(message.title());
        mailMessage.setText(message.content());

        log.info("Dispatching email notification {} to {} with subject '{}'",
                message.id(), maskEmail(message.recipientTarget()), message.title());
        mailSender.send(mailMessage);
    }

    /**
     * Masks an email address for logging, e.g. {@code alice@example.com -> a***@example.com}.
     */
    public static String maskEmail(String email) {
        if (email == null) {
            return "***";
        }
        int at = email.indexOf('@');
        if (at <= 0) {
            return "***";
        }
        return email.charAt(0) + "***" + email.substring(at);
    }
}
