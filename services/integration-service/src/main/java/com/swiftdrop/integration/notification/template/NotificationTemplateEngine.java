package com.swiftdrop.integration.notification.template;

import com.swiftdrop.common.EventEnvelope;
import com.swiftdrop.integration.notification.dto.UserRegisteredEvent;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;
import org.springframework.web.util.UriUtils;

@Component
public class NotificationTemplateEngine {

    public record RenderedTemplate(String subject, String body, String emailBody, String emailHtmlBody) {
        public RenderedTemplate(String subject, String body) {
            this(subject, body, body, null);
        }

        public RenderedTemplate(String subject, String body, String emailBody) {
            this(subject, body, emailBody, null);
        }
    }

    private final String publicBaseUrl;

    public NotificationTemplateEngine(
            @Value("${swiftdrop.mail.public-base-url:}") String publicBaseUrl) {
        this.publicBaseUrl = normalizePublicBaseUrl(publicBaseUrl);
    }

    public RenderedTemplate render(EventEnvelope event) {
        return render(event, null);
    }

    public RenderedTemplate render(EventEnvelope event, String courierName) {
        String trackingNo = (event.trackingNumber() != null && !event.trackingNumber().isBlank())
                ? event.trackingNumber()
                : (event.parcelId() != null ? event.parcelId() : "N/A");

        String eventType = event.eventType() != null ? event.eventType() : "";
        String toStatus = event.toStatus() != null ? event.toStatus() : "";

        String subject;
        String introMessage;
        String statusLabel;

        if ("PARCEL_ASSIGNED".equalsIgnoreCase(eventType) || "parcel.assigned.v1".equalsIgnoreCase(eventType)) {
            subject = "SwiftDrop: Courier Assigned (" + trackingNo + ")";
            introMessage = "A courier has been assigned to collect your package.";
            statusLabel = "COURIER ASSIGNED";
        } else if ("PARCEL_CREATED".equalsIgnoreCase(eventType) || "parcel.created.v1".equalsIgnoreCase(eventType)) {
            subject = "SwiftDrop: Parcel Order Confirmed (" + trackingNo + ")";
            introMessage = "Thank you for booking with SwiftDrop. Your delivery order has been created.";
            statusLabel = "ORDER CONFIRMED";
        } else if ("USER_REGISTERED".equalsIgnoreCase(eventType) || "user.registered.v1".equalsIgnoreCase(eventType)) {
            subject = "Welcome to SwiftDrop!";
            introMessage = "Your account has been created. Start booking parcel deliveries anytime.";
            statusLabel = "ACCOUNT ACTIVE";
        } else {
            switch (toStatus.toUpperCase()) {
                case "CREATED" -> {
                    subject = "SwiftDrop: Parcel Order Confirmed (" + trackingNo + ")";
                    introMessage = "Thank you for booking with SwiftDrop. Your delivery order has been created.";
                    statusLabel = "ORDER CONFIRMED";
                }
                case "PICKED_UP" -> {
                    subject = "SwiftDrop: Parcel Picked Up";
                    introMessage = "Your courier has collected parcel " + trackingNo + ".";
                    statusLabel = "PICKED UP";
                }
                case "IN_TRANSIT" -> {
                    subject = "SwiftDrop: Package In Transit";
                    introMessage = "Your parcel " + trackingNo + " is currently moving between sorting facilities.";
                    statusLabel = "IN TRANSIT";
                }
                case "OUT_FOR_DELIVERY" -> {
                    subject = "SwiftDrop: Out for Delivery Today!";
                    introMessage = "Get ready! Courier is on the way to your delivery address with parcel " + trackingNo + ".";
                    statusLabel = "OUT FOR DELIVERY";
                }
                case "DELIVERED" -> {
                    subject = "SwiftDrop: Parcel Delivered!";
                    introMessage = "Your package " + trackingNo + " has been delivered successfully. Thank you for using SwiftDrop.";
                    statusLabel = "DELIVERED";
                }
                case "FAILED" -> {
                    String reason = (event.reason() != null && !event.reason().isBlank())
                            ? event.reason()
                            : "Delivery attempt unsuccessful";
                    subject = "SwiftDrop: Delivery Attempt Failed";
                    introMessage = "Delivery for " + trackingNo + " could not be completed. Reason: " + reason + ". A re-attempt will be scheduled.";
                    statusLabel = "DELIVERY FAILED";
                }
                case "CANCELLED" -> {
                    subject = "SwiftDrop: Parcel Booking Cancelled";
                    introMessage = "Parcel " + trackingNo + " has been cancelled as requested.";
                    statusLabel = "CANCELLED";
                }
                default -> {
                    subject = "SwiftDrop: Status Update for " + trackingNo;
                    introMessage = "Your parcel " + trackingNo + " status has changed to "
                            + (toStatus.isBlank() ? "an updated status" : toStatus) + ".";
                    statusLabel = toStatus.isBlank() ? "STATUS UPDATE" : toStatus.toUpperCase();
                }
            }
        }

        Map<String, String> details = new LinkedHashMap<>();
        details.put("Tracking number", trackingNo);
        details.put("Shipment status", statusLabel);
        addDetail(details, "Assigned courier", courierName);
        addDetail(details, "Reason", event.reason());

        String parcelDetailsUrl = event.parcelId() == null || event.parcelId().isBlank()
                ? null
                : publicUrl("/customer/parcels/"
                        + UriUtils.encodePathSegment(event.parcelId(), StandardCharsets.UTF_8));
        String plainEmail = renderPlainEmail(
                "Shipment update", introMessage, details, "Track your parcel", parcelDetailsUrl, "SwiftDrop Logistics & Dispatch");
        String htmlEmail = renderHtmlEmail(
                "DELIVERY NOTIFICATION", "Shipment update", introMessage, details,
                "Track your parcel", parcelDetailsUrl, "SwiftDrop Logistics & Dispatch");

        return new RenderedTemplate(subject, introMessage, plainEmail, htmlEmail);
    }

    public RenderedTemplate render(UserRegisteredEvent event) {
        String name = event.fullName() != null && !event.fullName().isBlank()
                ? event.fullName()
                : "there";
        String inAppBody = "Hello " + name + ", your account has been created. Start booking parcel deliveries anytime.";
        String intro = "Thank you for joining SwiftDrop! Your personal delivery account is ready to use.";

        Map<String, String> details = new LinkedHashMap<>();
        details.put("Account name", name);
        addDetail(details, "Account email", event.email());
        details.put("Account role", event.role() != null ? event.role() : "Customer");

        String loginUrl = publicUrl("/login");
        String plainEmail = renderPlainEmail(
                "Welcome to SwiftDrop", intro, details, "Sign in to SwiftDrop", loginUrl, "SwiftDrop Customer Care");
        String htmlEmail = renderHtmlEmail(
                "WELCOME ABOARD", "Welcome to SwiftDrop", intro, details,
                "Sign in to SwiftDrop", loginUrl, "SwiftDrop Customer Care");

        return new RenderedTemplate("Welcome to SwiftDrop!", inAppBody, plainEmail, htmlEmail);
    }

    private String renderPlainEmail(
            String heading,
            String intro,
            Map<String, String> details,
            String actionLabel,
            String actionUrl,
            String signoff) {
        StringBuilder body = new StringBuilder("SwiftDrop\n");
        body.append(heading).append("\n\nHello,\n\n").append(intro).append("\n\n");
        details.forEach((key, value) -> body.append(key).append(": ").append(value).append('\n'));

        if (actionUrl != null) {
            body.append('\n').append(actionLabel).append(": ").append(actionUrl).append('\n');
        }
        if (!publicBaseUrl.isBlank()) {
            body.append("SwiftDrop website: ").append(publicBaseUrl).append('\n');
        }

        return body.append("\nRegards,\n")
                .append(signoff)
                .append("\n\nThis is an automated notification. Replies are not monitored.\n")
                .toString();
    }

    private String renderHtmlEmail(
            String tagline,
            String heading,
            String intro,
            Map<String, String> details,
            String actionLabel,
            String actionUrl,
            String signoff) {
        StringBuilder rows = new StringBuilder();
        details.forEach((key, value) -> rows.append("""
                <tr>
                  <td style="padding:12px 14px;border-bottom:1px solid #eee7e0;color:#6f6d85;font-size:13px;">%s</td>
                  <td style="padding:12px 14px;border-bottom:1px solid #eee7e0;color:#1d1b2c;font-size:13px;font-weight:700;text-align:right;">%s</td>
                </tr>
                """.formatted(escapeHtml(key), escapeHtml(value))));

        StringBuilder html = new StringBuilder("""
                <!doctype html>
                <html lang="en">
                <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
                <body style="margin:0;padding:0;background:#f5f2ee;color:#1d1b2c;font-family:Arial,Helvetica,sans-serif;">
                  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="background:#f5f2ee;padding:28px 12px;">
                    <tr><td align="center">
                      <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #eee7e0;border-radius:16px;overflow:hidden;">
                        <tr>
                          <td style="padding:26px 30px;background:#1d1b2c;border-bottom:4px solid #a53a26;">
                            <div style="font-size:25px;line-height:30px;font-weight:800;letter-spacing:-.4px;color:#ffffff;">SwiftDrop</div>
                            <div style="margin-top:5px;font-size:11px;line-height:16px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#f0c4b8;">%s</div>
                          </td>
                        </tr>
                        <tr><td style="padding:30px;">
                          <h1 style="margin:0 0 12px;font-size:23px;line-height:30px;color:#1d1b2c;">%s</h1>
                          <p style="margin:0 0 24px;font-size:15px;line-height:24px;color:#3a384e;">%s</p>
                          <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="border:1px solid #eee7e0;border-radius:12px;background:#faf8f6;overflow:hidden;">
                            <tbody>
                """.formatted(escapeHtml(tagline), escapeHtml(heading), escapeHtml(intro)));
        html.append(rows);
        html.append("""
                            </tbody>
                          </table>
                """);

        if (actionUrl != null) {
            html.append("""
                          <div style="padding:26px 0 8px;text-align:center;">
                            <a href="%s" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#a53a26;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;">%s</a>
                          </div>
                """.formatted(escapeHtml(actionUrl), escapeHtml(actionLabel)));
        }

        html.append("""
                          <p style="margin:20px 0 0;font-size:14px;line-height:22px;color:#3a384e;">Regards,<br><strong>%s</strong></p>
                        </td></tr>
                        <tr>
                          <td style="padding:18px 30px;background:#faf8f6;border-top:1px solid #eee7e0;font-size:12px;line-height:19px;color:#6f6d85;">
                            <div>This is an automated notification from SwiftDrop. Replies are not monitored.</div>
                """.formatted(escapeHtml(signoff)));

        if (!publicBaseUrl.isBlank()) {
            html.append("""
                            <div style="margin-top:8px;"><a href="%s" style="color:#a53a26;font-weight:700;text-decoration:underline;">Visit SwiftDrop</a></div>
                    """.formatted(escapeHtml(publicBaseUrl)));
        }

        return html.append("""
                          </td>
                        </tr>
                      </table>
                    </td></tr>
                  </table>
                </body>
                </html>
                """).toString();
    }

    private String publicUrl(String path) {
        return publicBaseUrl.isBlank() ? null : publicBaseUrl + path;
    }

    private static String normalizePublicBaseUrl(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }

        String baseUrl = value.trim().replaceAll("/+$", "");
        URI uri = URI.create(baseUrl);
        if (!("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                || uri.getHost() == null
                || uri.getRawQuery() != null
                || uri.getRawFragment() != null) {
            throw new IllegalArgumentException("SWIFTDROP_PUBLIC_BASE_URL must be an absolute HTTP(S) URL without a query or fragment");
        }
        return baseUrl;
    }

    private static void addDetail(Map<String, String> details, String key, String value) {
        if (value != null && !value.isBlank()) {
            details.put(key, value);
        }
    }

    private static String escapeHtml(String value) {
        return HtmlUtils.htmlEscape(value == null ? "" : value, StandardCharsets.UTF_8.name());
    }
}
