#include <fcntl.h>
#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <unistd.h>
#include <xf86drm.h>
#include <xf86drmMode.h>

struct display {
    uint32_t id, previous;
    uint64_t last;
    unsigned frames, changes, inactive, gaps, late;
};

static int64_t milliseconds(void) {
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    return now.tv_sec * 1000 + now.tv_nsec / 1000000;
}

static int queue(int fd, struct display *display) {
    uint32_t flags = display->frames ? 0 : DRM_CRTC_SEQUENCE_RELATIVE;
    return drmCrtcQueueSequence(fd, display->id, flags, display->last + 1, NULL, display->id);
}

static int sample(int fd, struct display *display, uint64_t sequence, int finished) {
    if (display->frames && sequence != display->last + 1) {
        if (!display->gaps)
            fprintf(stderr, "CRTC %u first sequence gap from %" PRIu64 " to %" PRIu64 "\n",
                    display->id, display->last, sequence);
        display->gaps++;
    }
    display->last = sequence;
    display->frames++;
    if (!finished && queue(fd, display))
        return -1;
    struct drm_mode_crtc current = {.crtc_id = display->id};
    if (drmIoctl(fd, DRM_IOCTL_MODE_GETCRTC, &current))
        return -1;
    uint64_t observed, timestamp;
    if (drmCrtcGetSequence(fd, display->id, &observed, &timestamp))
        return -1;
    if (observed != sequence)
        display->late++;
    if (!current.mode_valid || !current.fb_id || !current.mode.hdisplay || !current.mode.vdisplay)
        display->inactive++;
    if (display->frames > 1 && current.fb_id != display->previous)
        display->changes++;
    display->previous = current.fb_id;
    return 0;
}

static int measure(int fd, struct display *displays, int count, int seconds) {
    int64_t end = milliseconds() + seconds * 1000;
    int pending = count;
    while (pending) {
        struct drm_event_crtc_sequence event;
        if (read(fd, &event, sizeof(event)) != sizeof(event) ||
            event.base.type != DRM_EVENT_CRTC_SEQUENCE || event.base.length != sizeof(event))
            return EXIT_FAILURE;
        for (int i = 0; i < count; i++) {
            struct display *display = &displays[i];
            if (display->id != event.user_data)
                continue;
            int finished = milliseconds() >= end;
            if (sample(fd, display, event.sequence, finished)) {
                perror("sampling display");
                return EXIT_FAILURE;
            }
            if (finished)
                pending--;
            break;
        }
    }
    int result = EXIT_SUCCESS;
    for (int i = 0; i < count; i++) {
        struct display *display = &displays[i];
        printf("CRTC %u: %u refreshes, %u framebuffer changes, %u inactive, %u sequence gaps\n",
               display->id, display->frames, display->changes, display->inactive, display->gaps);
        if (display->late)
            fprintf(stderr, "CRTC %u: %u late samples\n", display->id, display->late);
        if (!display->changes || display->inactive || display->gaps || display->late)
            result = EXIT_FAILURE;
    }
    return result;
}

int main(int argc, char **argv) {
    if (argc != 3)
        return EXIT_FAILURE;
    int seconds = atoi(argv[2]);
    if (seconds < 1 || seconds > 120)
        return EXIT_FAILURE;
    int fd = open(argv[1], O_RDWR | O_CLOEXEC);
    if (fd < 0)
        return EXIT_FAILURE;
    drmModeRes *resources = drmModeGetResources(fd);
    if (!resources || !resources->count_crtcs)
        return EXIT_FAILURE;
    struct display *displays = calloc(resources->count_crtcs, sizeof(*displays));
    if (!displays)
        return EXIT_FAILURE;
    int count = 0;
    for (int i = 0; i < resources->count_crtcs; i++) {
        drmModeCrtc *crtc = drmModeGetCrtc(fd, resources->crtcs[i]);
        if (!crtc)
            return EXIT_FAILURE;
        if (crtc->mode_valid && crtc->buffer_id)
            displays[count++].id = crtc->crtc_id;
        drmModeFreeCrtc(crtc);
    }
    drmModeFreeResources(resources);
    if (!count)
        return EXIT_FAILURE;
    printf("Measuring %d active displays\n", count);
    for (int i = 0; i < count; i++) {
        if (queue(fd, &displays[i])) {
            perror("queueing first refresh");
            return EXIT_FAILURE;
        }
    }
    alarm(seconds + 2);
    int result = measure(fd, displays, count, seconds);
    free(displays);
    close(fd);
    return result;
}
