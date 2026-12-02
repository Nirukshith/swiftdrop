package com.swiftdrop.integration.notification.channel;

import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class EmailChannelTest {

    @Test
    void sendsHtmlEmailWithPlainTextAlternative() throws Exception {
        @SuppressWarnings("unchecked")
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        JavaMailSender mailSender = mock(JavaMailSender.class);
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(provider.getIfAvailable()).thenReturn(mailSender);
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);

        NotificationMessage notification = new NotificationMessage(
                "email-1",
                "event-1",
                "customer-1",
                "parcel-1",
                "SD-20261028-101",
                "customer@example.com",
                "SwiftDrop shipment update",
                "Track your parcel: https://swiftdrop-sigma.vercel.app/customer/parcels/pcl-101",
                "<html><body><a href=\"https://swiftdrop-sigma.vercel.app/customer/parcels/pcl-101\">Track your parcel</a></body></html>",
                1L,
                Instant.now()
        );

        new EmailChannel(provider).send(notification);

        verify(mailSender).send(mimeMessage);
        mimeMessage.saveChanges();
        assertThat(mimeMessage.getContentType()).contains("multipart");
        List<String> textParts = new ArrayList<>();
        collectTextParts(mimeMessage, textParts);
        assertThat(textParts)
                .anySatisfy(text -> assertThat(text).contains(
                        "Track your parcel: https://swiftdrop-sigma.vercel.app/customer/parcels/pcl-101"))
                .anySatisfy(text -> assertThat(text).contains("<a href="));
    }

    private static void collectTextParts(Part part, List<String> textParts) throws Exception {
        if (part.isMimeType("text/plain") || part.isMimeType("text/html")) {
            textParts.add(part.getContent().toString());
            return;
        }

        Object content = part.getContent();
        if (content instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                collectTextParts(multipart.getBodyPart(i), textParts);
            }
        }
    }
}
