package com.swiftdrop.common.mail;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SwiftDropEmailTemplateTest {

    @Test
    void buildsStandardFormattedEmail() {
        String email = SwiftDropEmailTemplate.builder()
                .recipientName("Alice")
                .headerTitle("SWIFTDROP SECURITY")
                .headerTagline("Account Verification")
                .intro("Please use the code below:")
                .highlightBox("Verification Code", "123456")
                .addDetail("Email", "alice@example.com")
                .advisory("Expires in 10 minutes.")
                .signoffTeam("SwiftDrop Security Team")
                .build();

        assertThat(email).contains("SWIFTDROP SECURITY");
        assertThat(email).contains("Hello Alice,");
        assertThat(email).contains("Please use the code below:");
        assertThat(email).contains("123456");
        assertThat(email).contains("alice@example.com");
        assertThat(email).contains("Expires in 10 minutes.");
        assertThat(email).contains("SwiftDrop Security Team");
        assertThat(email).contains("support@swiftdrop.lk");
    }
}
