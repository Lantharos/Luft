#include <assert.h>
#include <security/pam_appl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

static const char *activation;

struct credentials {
    const char *password;
    unsigned prompts;
};

static int respond(int count, const struct pam_message **messages,
                   struct pam_response **responses, void *data) {
    struct credentials *credentials = data;
    if (count != 1)
        return PAM_CONV_ERR;
    if (messages[0]->msg_style != PAM_PROMPT_ECHO_OFF) {
        fprintf(stderr, "%s\n", messages[0]->msg);
        *responses = calloc(1, sizeof **responses);
        return PAM_SUCCESS;
    }
    credentials->prompts++;
    *responses = calloc(1, sizeof **responses);
    const char *reply = credentials->password;
    if (activation && credentials->prompts == 1) {
        assert(!strncmp(messages[0]->msg, "Recovery key:", 13));
        reply = activation;
    }
    (*responses)->resp = strdup(reply);
    return PAM_SUCCESS;
}

static pam_handle_t *start(const char *service, struct credentials *credentials) {
    pam_handle_t *handle = NULL;
    struct pam_conv conversation = {respond, credentials};
    assert(pam_start(service, "owner", &conversation, &handle) == PAM_SUCCESS);
    int status = pam_authenticate(handle, 0);
    if (status != PAM_SUCCESS)
        fprintf(stderr, "%s: %s\n", service, pam_strerror(handle, status));
    assert(credentials->prompts == 1 || (activation && credentials->prompts == 2));
    if (status == PAM_AUTH_ERR) {
        pam_end(handle, status);
        return NULL;
    }
    assert(status == PAM_SUCCESS);
    return handle;
}

static pam_handle_t *login(struct credentials *credentials) {
    pam_handle_t *handle = start("greetd", credentials);
    assert(handle && pam_acct_mgmt(handle, 0) == PAM_SUCCESS);
    assert(pam_setcred(handle, PAM_ESTABLISH_CRED) == PAM_SUCCESS);
    assert(pam_open_session(handle, 0) == PAM_SUCCESS);
    return handle;
}

static void logout(pam_handle_t *handle) {
    assert(pam_close_session(handle, 0) == PAM_SUCCESS);
    assert(pam_setcred(handle, PAM_DELETE_CRED) == PAM_SUCCESS);
    assert(pam_end(handle, PAM_SUCCESS) == PAM_SUCCESS);
}

int main(int argc, char **argv) {
    assert(getpid() != 1 && access("/bin/relocate", X_OK) == 0);
    if (argc == 2 && !strcmp(argv[1], "activate")) {
        activation = "legal winner thank year wave sausage worth useful legal winner thank yellow";
        struct credentials refused = {"owner-password", 0};
        assert(!start("greetd", &refused));
        assert(access("/dev/mapper/luft-machine", F_OK) == -1);
        activation = "letter advice cage absurd amount doctor acoustic avoid letter advice cage above";
        struct credentials wrong = {"wrong-password", 0};
        assert(!start("greetd", &wrong));
        assert(access("/dev/mapper/luft-machine", F_OK) == -1);
        struct credentials owner = {"owner-password", 0};
        pam_handle_t *session = login(&owner);
        assert(owner.prompts == 2);
        assert(access("/var/home/owner/document", R_OK) == 0);
        logout(session);
        puts("Account activated in the greeter");
        return 0;
    }
    if (argc == 2 && !strcmp(argv[1], "change")) {
        struct credentials replacement = {"replacement-password", 0};
        struct pam_conv conversation = {respond, &replacement};
        pam_handle_t *handle = NULL;
        assert(pam_start("change", "owner", &conversation, &handle) == PAM_SUCCESS);
        int changed = pam_chauthtok(handle, 0);
        if (changed != PAM_SUCCESS)
            fprintf(stderr, "Password change: %s\n", pam_strerror(handle, changed));
        pam_end(handle, changed);
        return changed;
    }
    if (argc == 2 && !strcmp(argv[1], "recovered")) {
        struct credentials previous = {"replacement-password", 0};
        assert(!start("greetd", &previous));
        struct credentials recovered = {"recovered-password", 0};
        pam_handle_t *session = login(&recovered);
        assert(access("/var/home/owner/document", R_OK) == 0);
        logout(session);
        return 0;
    }
    if (argc == 2 && !strcmp(argv[1], "changed")) {
        struct credentials replacement = {"replacement-password", 0};
        pam_handle_t *session = login(&replacement);
        assert(access("/var/home/owner/document", R_OK) == 0);
        logout(session);
        return 0;
    }
    struct credentials wrong = {"wrong-password", 0};
    assert(!start("greetd", &wrong));
    struct credentials restricted = {"owner-password", 0};
    pam_handle_t *denied = start("denied", &restricted);
    assert(denied && pam_acct_mgmt(denied, 0) != PAM_SUCCESS);
    pam_end(denied, PAM_PERM_DENIED);
    assert(access("/dev/mapper/luft-machine", F_OK) == -1);
    struct credentials first = {"owner-password", 0}, second = first;
    pam_handle_t *session = login(&first);
    pam_handle_t *another = login(&second);
    logout(session);
    struct stat home;
    assert(stat("/var/home/owner", &home) == 0 && home.st_uid == 1000);
    assert(access("/var/home/owner/document", R_OK) == 0);
    pid_t child = fork();
    assert(child >= 0);
    if (child == 0) {
        execl("/bin/password-test", "password-test", NULL);
        _exit(127);
    }
    int status;
    assert(waitpid(child, &status, 0) == child && WIFEXITED(status) && WEXITSTATUS(status) == 0);
    logout(another);
    assert(access("/var/home/owner/document", F_OK) == -1);
    puts("One prompt per login, last session locked");
}
