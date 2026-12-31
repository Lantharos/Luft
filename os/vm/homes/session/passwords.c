#include <assert.h>
#include <security/pam_appl.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

struct attempt {
    const char *password;
    bool delayed;
};

static int answer(int count, const struct pam_message **messages,
                  struct pam_response **responses, void *data) {
    struct attempt *attempt = data;
    *responses = calloc(count, sizeof **responses);
    for (int i = 0; i < count; i++) {
        const struct pam_message *message = messages[i];
        if (message->msg_style == PAM_PROMPT_ECHO_OFF)
            (*responses)[i].resp = strdup(attempt->password);
        else if (message->msg_style == PAM_PROMPT_ECHO_ON)
            (*responses)[i].resp = strdup("password");
        else if (strstr(message->msg, "Try again in "))
            attempt->delayed = true;
    }
    return PAM_SUCCESS;
}

static void check_from(const char *host, const char *service, bool correct, bool delayed) {
    struct attempt attempt = {correct ? "owner-password" : "incorrect", false};
    struct pam_conv conversation = {answer, &attempt};
    pam_handle_t *handle = NULL;
    assert(pam_start(service, "owner", &conversation, &handle) == PAM_SUCCESS);
    assert(pam_set_item(handle, PAM_RHOST, host) == PAM_SUCCESS);
    int status = pam_authenticate(handle, 0);
    fprintf(stderr, "%s: %s%s\n", service, pam_strerror(handle, status),
            attempt.delayed ? " (waiting)" : "");
    assert(attempt.delayed == delayed);
    assert(status == ((correct && !delayed) ? PAM_SUCCESS : PAM_AUTH_ERR));
    pam_end(handle, status);
}

static void check(const char *service, bool correct, bool delayed) {
    check_from(NULL, service, correct, delayed);
}

static void check_planted(void) {
    struct attempt attempt = {"planted-password", false};
    struct pam_conv conversation = {answer, &attempt};
    pam_handle_t *handle = NULL;
    assert(pam_start("password-auth", "root", &conversation, &handle) == PAM_SUCCESS);
    int status = pam_authenticate(handle, 0);
    pam_end(handle, status);
    assert(status == PAM_AUTH_ERR);
    puts("Planted root password refused");
    assert(pam_start("sshd", "stranger", &conversation, &handle) == PAM_SUCCESS);
    status = pam_acct_mgmt(handle, 0);
    pam_end(handle, status);
    assert(status == PAM_AUTH_ERR);
    puts("Planted account refused");
}

int main(int argc, char **argv) {
    assert(access("/usr/libexec/login-check", X_OK) == 0);
    if (argc == 2 && !strcmp(argv[1], "planted")) {
        check_planted();
        return 0;
    }
    if (argc == 2 && !strcmp(argv[1], "resume")) {
        check("sudo", false, false);
        check("luft-unlock-screen", true, true);
        sleep(30);
        check("luft-unlock-screen", true, false);
        puts("Password failures survived restart");
        return 0;
    }
    check("luft-unlock-screen", true, false);
    check("sudo", false, false);
    check("luft-unlock-screen", false, false);
    check("luft-password", false, false);
    check("polkit-1", false, false);
    if (argc == 2 && !strcmp(argv[1], "prepare")) return 0;
    check("password-auth", false, false);
    check("luft-unlock-screen", true, true);
    check("sudo", true, true);
    for (int i = 0; i < 5; i++) check_from("192.0.2.1", "password-auth", false, false);
    check_from("192.0.2.1", "password-auth", true, true);
    sleep(30);
    check("sudo", true, false);
    check("luft-unlock-screen", true, false);
    puts("Shared password delay verified");
}
