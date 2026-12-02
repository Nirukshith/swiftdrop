package com.swiftdrop.integration.notification.channel;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;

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

        log.info("Dispatching email notification {} to {} with subject '{}'",
                message.id(), maskEmail(message.recipientTarget()), message.title());

        if (message.htmlContent() == null || message.htmlContent().isBlank()) {
            SimpleMailMessage mailMessage = new SimpleMailMessage();
            mailMessage.setFrom(senderEmail);
            mailMessage.setTo(message.recipientTarget());
            mailMessage.setSubject(message.title());
            mailMessage.setText(message.content());
            mailSender.send(mailMessage);
        } else {
            sendMultipart(mailSender, message);
        }
    }

    private void sendMultipart(JavaMailSender mailSender, NotificationMessage message) {
        MimeMessage mimeMessage = mailSender.createMimeMessage();
        try {
            MimeMessageHelper helper = new MimeMessageHelper(
                    mimeMessage, true, StandardCharsets.UTF_8.name());
            helper.setFrom(senderEmail);
            helper.setTo(message.recipientTarget());
            helper.setSubject(message.title());
            helper.setText(message.content(), message.htmlContent());
        } catch (MessagingException exception) {
            throw new MailPreparationException(
                    "Failed to prepare HTML notification email " + message.id(), exception);
        }
        mailSender.send(mimeMessage);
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
