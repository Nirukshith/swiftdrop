package com.swiftdrop.integration.notification.template;

import com.swiftdrop.common.EventEnvelope;
import com.swiftdrop.common.mail.SwiftDropEmailTemplate;
import com.swiftdrop.integration.notification.dto.UserRegisteredEvent;
import org.springframework.stereotype.Component;

@Component
public class NotificationTemplateEngine {

    public record RenderedTemplate(String subject, String body, String emailBody) {
        public RenderedTemplate(String subject, String body) {
            this(subject, body, body);
        }
    }

    public RenderedTemplate render(EventEnvelope event) {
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
            introMessage = "Thank you for booking with SwiftDrop. Your delivery order has been created. Track live at /track/" + trackingNo + ".";
            statusLabel = "ORDER CONFIRMED";
        } else if ("USER_REGISTERED".equalsIgnoreCase(eventType) || "user.registered.v1".equalsIgnoreCase(eventType)) {
            subject = "Welcome to SwiftDrop!";
            introMessage = "Your account has been created. Start booking parcel deliveries anytime.";
            statusLabel = "ACCOUNT ACTIVE";
        } else {
            switch (toStatus.toUpperCase()) {
                case "CREATED" -> {
                    subject = "SwiftDrop: Parcel Order Confirmed (" + trackingNo + ")";
                    introMessage = "Thank you for booking with SwiftDrop. Your delivery order has been created. Track live at /track/" + trackingNo + ".";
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
                    introMessage = "Your parcel " + trackingNo + " status has changed to " + toStatus + ".";
                    statusLabel = toStatus.toUpperCase();
                }
            }
        }

        var builder = SwiftDropEmailTemplate.builder()
                .headerTitle("SWIFTDROP DELIVERY TRACKING")
                .headerTagline("Live Shipment Notification")
                .intro(introMessage)
                .addDetail("Tracking Number", trackingNo)
                .addDetail("Shipment Status", statusLabel);

        if (event.courierId() != null && !event.courierId().isBlank()) {
            builder.addDetail("Assigned Courier ID", event.courierId());
        }
        if (event.reason() != null && !event.reason().isBlank()) {
            builder.addDetail("Reason", event.reason());
        }

        builder.advisory("You can track your package live at any time by visiting:\nhttps://swiftdrop.lk/track/" + trackingNo)
                .signoffTeam("SwiftDrop Logistics & Dispatch");

        String emailBody = builder.build();

        return new RenderedTemplate(subject, introMessage, emailBody);
    }

    public RenderedTemplate render(UserRegisteredEvent event) {
        String name = event.fullName() != null && !event.fullName().isBlank()
                ? event.fullName()
                : "there";
        String inAppBody = "Hello " + name + ", your account has been created. Start booking parcel deliveries anytime.";
        String emailBody = SwiftDropEmailTemplate.builder()
                .recipientName(name)
                .headerTitle("SWIFTDROP DELIVERY NETWORK")
                .headerTagline("Welcome to SwiftDrop")
                .intro("Thank you for joining SwiftDrop! Your personal delivery account has been successfully created and is ready to use.")
                .addDetail("Account Name", name)
                .addDetail("Account Email", event.email())
                .addDetail("Account Role", event.role() != null ? event.role() : "Customer")
                .advisory("You can now book parcel deliveries across Sri Lanka, track packages live in real time, and receive instant status alerts.")
                .signoffTeam("SwiftDrop Customer Care Team")
                .build();

        return new RenderedTemplate(
                "Welcome to SwiftDrop!",
                inAppBody,
                emailBody
        );
    }
}
