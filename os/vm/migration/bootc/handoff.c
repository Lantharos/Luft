#include <fcntl.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <unistd.h>
#include <xf86drm.h>
#include <xf86drmMode.h>

static int64_t milliseconds(void) {
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    return now.tv_sec * 1000 + now.tv_nsec / 1000000;
}

static int measure(int fd, uint32_t id, int seconds) {
    unsigned frames = 0, changes = 0, blank = 0, missed = 0;
    uint32_t previous = 0, last = 0;
    int64_t start = milliseconds();
    while (milliseconds() - start < seconds * 1000) {
        drmVBlank event = {.request = {.type = DRM_VBLANK_RELATIVE, .sequence = 1}};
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
            fprintf(stderr, "Display sequence went from %u to %u\n", last, sequence);
            missed++;
        }
        if (!current->mode_valid || !current->buffer_id || !current->width || !current->height) {
            fprintf(stderr, "Display inactive at refresh %u\n", sequence);
            blank++;
        }
        if (frames && current->buffer_id != previous)
            changes++;
        previous = current->buffer_id;
        last = sequence;
        frames++;
        drmModeFreeCrtc(current);
    }
    printf("%u refreshes, %u framebuffer changes, %u inactive, %u sequence gaps\n",
           frames, changes, blank, missed);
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
    uint32_t id = resources->crtcs[0];
    drmModeFreeResources(resources);
    alarm(seconds + 2);
    int result = measure(fd, id, seconds);
    close(fd);
    return result;
}
