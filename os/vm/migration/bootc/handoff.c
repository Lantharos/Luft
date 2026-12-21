#include <fcntl.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#include <xf86drm.h>
#include <xf86drmMode.h>

static int64_t milliseconds(void) {
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    return now.tv_sec * 1000 + now.tv_nsec / 1000000;
}

static int measure(int fd, unsigned index, uint32_t id, int seconds) {
    unsigned frames = 0, changes = 0, blank = 0, missed = 0;
    uint32_t previous = 0, last = 0, first_gap = 0, after_gap = 0;
    int64_t start = milliseconds();
    while (milliseconds() - start < seconds * 1000) {
        drmVBlank event = {.request = {
            .type = DRM_VBLANK_RELATIVE | (index << DRM_VBLANK_HIGH_CRTC_SHIFT),
            .sequence = 1,
        }};
        if (drmWaitVBlank(fd, &event)) {
            perror("drmWaitVBlank");
            return EXIT_FAILURE;
        }
        drmModeCrtc *current = drmModeGetCrtc(fd, id);
        if (!current) {
            perror("drmModeGetCrtc");
            return EXIT_FAILURE;
        }
        uint32_t sequence = event.reply.sequence;
        if (frames && sequence != last + 1) {
            if (!missed) {
                first_gap = last;
                after_gap = sequence;
            }
            missed++;
        }
        if (!current->mode_valid || !current->buffer_id || !current->width || !current->height) {
            if (!blank)
                fprintf(stderr, "CRTC %u inactive at refresh %u\n", id, sequence);
            blank++;
        }
        if (frames && current->buffer_id != previous)
            changes++;
        previous = current->buffer_id;
        last = sequence;
        frames++;
        drmModeFreeCrtc(current);
    }
    if (missed)
        fprintf(stderr, "CRTC %u first sequence gap from %u to %u\n", id, first_gap, after_gap);
    printf("CRTC %u: %u refreshes, %u framebuffer changes, %u inactive, %u sequence gaps\n",
           id, frames, changes, blank, missed);
    return changes && !blank && !missed ? EXIT_SUCCESS : EXIT_FAILURE;
}

int main(int argc, char **argv) {
    if (argc != 3)
        return EXIT_FAILURE;
    int seconds = atoi(argv[2]);
    if (seconds < 1 || seconds > 120)
        return EXIT_FAILURE;
    int fd = open(argv[1], O_RDWR | O_CLOEXEC);
    if (fd < 0) {
        perror("opening display");
        return EXIT_FAILURE;
    }
    drmModeRes *resources = drmModeGetResources(fd);
    if (!resources || !resources->count_crtcs) {
        fprintf(stderr, "Missing virtual display\n");
        return EXIT_FAILURE;
    }
    int displays = 0;
    int result = EXIT_SUCCESS;
    for (int i = 0; i < resources->count_crtcs; i++) {
        drmModeCrtc *crtc = drmModeGetCrtc(fd, resources->crtcs[i]);
        if (!crtc) {
            result = EXIT_FAILURE;
            break;
        }
        int active = crtc->mode_valid && crtc->buffer_id;
        drmModeFreeCrtc(crtc);
        if (!active)
            continue;
        pid_t child = fork();
        if (child < 0) {
            result = EXIT_FAILURE;
            break;
        }
        if (!child) {
            alarm(seconds + 2);
            return measure(fd, i, resources->crtcs[i], seconds);
        }
        displays++;
    }
    drmModeFreeResources(resources);
    close(fd);
    printf("Measuring %d active displays\n", displays);
    if (!displays)
        return EXIT_FAILURE;
    for (int i = 0; i < displays; i++) {
        int status;
        if (wait(&status) < 0 || !WIFEXITED(status) || WEXITSTATUS(status) != EXIT_SUCCESS)
            result = EXIT_FAILURE;
    }
    return result;
}
