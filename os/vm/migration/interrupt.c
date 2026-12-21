#define _GNU_SOURCE
#include <assert.h>
#include <fcntl.h>
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <sys/inotify.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

int main(int argc, char **argv) {
    assert(argc > 2 && access("/bin/relocate", X_OK) == 0);
    char cmdline[4096] = {0};
    int args = open("/proc/cmdline", O_RDONLY | O_CLOEXEC);
    assert(read(args, cmdline, sizeof cmdline - 1) > 0 && strstr(cmdline, " luft.migration-vm "));
    int file = open(argv[1], O_RDONLY | O_NOFOLLOW | O_CLOEXEC);
    int events = inotify_init1(IN_CLOEXEC);
    assert(file >= 0 && inotify_add_watch(events, argv[1], IN_MODIFY) >= 0);
    pid_t task = fork();
    assert(task >= 0);
    if (task == 0) {
        execvp(argv[2], &argv[2]);
        _exit(1);
    }
    struct inotify_event event;
    alarm(240);
    assert(read(events, &event, sizeof event) == sizeof event);
    assert(kill(task, SIGSTOP) == 0);
    int status;
    assert(waitpid(task, &status, WUNTRACED) == task && WIFSTOPPED(status));
    assert(fsync(file) == 0);
    struct stat metadata;
    assert(fstat(file, &metadata) == 0 && metadata.st_size > 0 && metadata.st_blocks == 0);
    fprintf(stderr, "Interrupting migration after releasing home data\n");
    usleep(200000);
    int reset = open("/proc/sysrq-trigger", O_WRONLY);
    assert(write(reset, "b", 1) == 1);
    return 1;
}
