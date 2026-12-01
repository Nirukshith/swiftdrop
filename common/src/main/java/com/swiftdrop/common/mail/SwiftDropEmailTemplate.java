package com.swiftdrop.common.mail;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Standard email template builder for SwiftDrop transactional and notification emails.
 * Enforces unified branding, structured details box, and standard support/legal footer
 * across all microservices and email types.
 */
public class SwiftDropEmailTemplate {

    private static final String BORDER_LINE = "============================================================";
    private static final String DIVIDER_LINE = "------------------------------------------------------------";

    private String recipientName;
    private String headerTitle = "SWIFTDROP DELIVERY NETWORK";
    private String headerTagline = "Fast • Reliable • Nationwide Delivery";
    private String intro;
    private final Map<String, String> details = new LinkedHashMap<>();
    private String highlightBoxTitle;
    private String highlightBoxContent;
    private String advisory;
    private String signoffTeam = "SwiftDrop Operations & Support";

    public static SwiftDropEmailTemplate builder() {
        return new SwiftDropEmailTemplate();
    }

    public SwiftDropEmailTemplate recipientName(String recipientName) {
        this.recipientName = recipientName;
        return this;
    }

    public SwiftDropEmailTemplate headerTitle(String headerTitle) {
        this.headerTitle = headerTitle;
        return this;
    }

    public SwiftDropEmailTemplate headerTagline(String headerTagline) {
        this.headerTagline = headerTagline;
        return this;
    }

    public SwiftDropEmailTemplate intro(String intro) {
        this.intro = intro;
        return this;
    }

    public SwiftDropEmailTemplate addDetail(String key, String value) {
        if (key != null && value != null && !value.isBlank()) {
            this.details.put(key, value);
        }
        return this;
    }

    public SwiftDropEmailTemplate highlightBox(String title, String content) {
        this.highlightBoxTitle = title;
        this.highlightBoxContent = content;
        return this;
    }

    public SwiftDropEmailTemplate advisory(String advisory) {
        this.advisory = advisory;
        return this;
    }

    public SwiftDropEmailTemplate signoffTeam(String signoffTeam) {
        this.signoffTeam = signoffTeam;
        return this;
    }

    public String build() {
        StringBuilder sb = new StringBuilder();

        // 1. Header Banner
        sb.append(BORDER_LINE).append("\n");
        sb.append(centerText(headerTitle, 60)).append("\n");
        if (headerTagline != null && !headerTagline.isBlank()) {
            sb.append(centerText(headerTagline, 60)).append("\n");
        }
        sb.append(BORDER_LINE).append("\n\n");

        // 2. Salutation
        if (recipientName != null && !recipientName.isBlank()) {
            sb.append("Hello ").append(recipientName.trim()).append(",\n\n");
        } else {
            sb.append("Hello,\n\n");
        }

        // 3. Intro message
        if (intro != null && !intro.isBlank()) {
            sb.append(intro.trim()).append("\n\n");
        }

        // 4. Highlight Box (e.g. Verification code or single prominent token)
        if (highlightBoxContent != null && !highlightBoxContent.isBlank()) {
            sb.append(DIVIDER_LINE).append("\n");
            if (highlightBoxTitle != null && !highlightBoxTitle.isBlank()) {
                sb.append(highlightBoxTitle.toUpperCase()).append(":\n");
            }
            sb.append("  ").append(highlightBoxContent.trim()).append("\n");
            sb.append(DIVIDER_LINE).append("\n\n");
        }

        // 5. Structured Details Box (Key-Value)
        if (!details.isEmpty()) {
            sb.append(DIVIDER_LINE).append("\n");
            for (Map.Entry<String, String> entry : details.entrySet()) {
                sb.append(String.format("%-22s: %s\n", entry.getKey(), entry.getValue()));
            }
            sb.append(DIVIDER_LINE).append("\n\n");
        }

        // 6. Advisory / Security / Next steps
        if (advisory != null && !advisory.isBlank()) {
            sb.append(advisory.trim()).append("\n\n");
        }

        // 7. Sign-off
        sb.append("Regards,\n");
        sb.append(signoffTeam != null ? signoffTeam : "SwiftDrop Team").append("\n\n");

        // 8. Standard Footer
        sb.append(DIVIDER_LINE).append("\n");
        sb.append("Need assistance? Contact support@swiftdrop.lk or visit https://swiftdrop.lk\n");
        sb.append("This is an automated notification from SwiftDrop Delivery Platform.\n");
        sb.append("Please do not reply directly to this email.\n");
        sb.append(BORDER_LINE);

        return sb.toString();
    }

    private static String centerText(String text, int width) {
        if (text == null) return "";
        if (text.length() >= width) return text;
        int padding = (width - text.length()) / 2;
        return " ".repeat(padding) + text;
    }
}
