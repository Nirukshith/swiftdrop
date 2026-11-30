package com.swiftdrop.integration.merchant;

/** Current assignment from parcel-service; no courier identifiers or contact details. */
public record AssignedCourier(String name, AssignmentStatus assignmentStatus) {
    public enum AssignmentStatus { ASSIGNED, UNASSIGNED }
}
