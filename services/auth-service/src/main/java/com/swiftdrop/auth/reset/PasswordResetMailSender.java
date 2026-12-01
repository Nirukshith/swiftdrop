package com.swiftdrop.auth.reset;

import com.swiftdrop.common.mail.SwiftDropEmailTemplate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

@Component
public class PasswordResetMailSender {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetMailSender.class);
    private static final String DEFAULT_SENDER_EMAIL = "noreply@swiftdrop.com";

    private final JavaMailSender mailSender;
    private final String senderEmail;

    public PasswordResetMailSender(
            JavaMailSender mailSender,
            @org.springframework.beans.factory.annotation.Value("${swiftdrop.mail.from:${spring.mail.username:}}") String configuredUsername) {
        this.mailSender = mailSender;
        this.senderEmail = configuredUsername == null || configuredUsername.isBlank()
                ? DEFAULT_SENDER_EMAIL
                : configuredUsername;
    }

    public void sendResetEmail(String recipientEmail, String resetCode) {
        try {
            String emailBody = SwiftDropEmailTemplate.builder()
                    .headerTitle("SWIFTDROP SECURITY")
                    .headerTagline("Password Reset Verification")
                    .intro("We received a request to reset the password for your SwiftDrop account.\nUse the verification code below to continue:")
                    .highlightBox("Verification Code", resetCode)
                    .advisory("This code expires in 10 minutes.\nFor your security, do not share this code with anyone.\nIf you did not request a password reset, you can safely ignore this email.")
                    .signoffTeam("SwiftDrop Security Team")
                    .build();

            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(senderEmail);
            message.setTo(recipientEmail);
            message.setSubject("Reset your SwiftDrop password");
            message.setText(emailBody);

            mailSender.send(message);
            log.info("Password reset email successfully sent to recipient: {}", recipientEmail);
        } catch (Exception e) {
            log.error("Failed to send password reset email to {}: {}", recipientEmail, e.getMessage(), e);
        }
    }
}

