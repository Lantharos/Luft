#define _GNU_SOURCE
#include <dirent.h>
#include <err.h>
#include <fcntl.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/statfs.h>
#include <time.h>
#include <unistd.h>

#define LAYER 1500
#define PROBES 65536
#define KEPT 60

static const char *root, *allocation;
static atomic_bool finished;
static atomic_ulong stored, refused, samples, waiting;
static double took[PROBES];
static unsigned probes, pause_between;
static char zeros[1 << 20];

static double now(void) {
    struct timespec time;
    clock_gettime(CLOCK_MONOTONIC, &time);
    return time.tv_sec + time.tv_nsec / 1e9;
}

static double number(const char *name, double unit) {
    char path[512], text[32] = "";
    snprintf(path, sizeof path, "%s/%s", allocation, name);
    int file = open(path, O_RDONLY);
    if (file < 0 || read(file, text, sizeof text - 1) < 0) err(1, "%s", path);
    close(file);
    return strtoull(text, NULL, 10) / unit;
}

static double unallocated(void) {
    struct statfs stats;
    if (statfs(root, &stats)) err(1, "%s", root);
    double gib = 1 << 30;
    return stats.f_blocks * (double)stats.f_bsize / gib - number("data/disk_total", gib) -
        number("metadata/disk_total", gib) - number("system/disk_total", gib);
}

static void report(const char *when) {
    double gib = 1 << 30, mib = 1 << 20;
    unsigned long wrote = 0;
    FILE *drive = fopen("/sys/block/vda/stat", "r");
    if (!drive || fscanf(drive, "%*u %*u %*u %*u %*u %*u %lu", &wrote) != 1) errx(1, "No drive");
    fclose(drive);
    printf("%-8s %5.2f GiB unallocated, data %5.2f of %5.2f GiB, metadata %3.0f of %3.0f MiB and %3.0f reserved, "
           "%.0f chunks and %.2f GiB moved, %.2f GiB written\n",
        when, unallocated(), number("data/bytes_used", gib), number("data/total_bytes", gib),
        number("metadata/bytes_used", mib), number("metadata/total_bytes", mib), number("metadata/bytes_may_use", mib),
        number("data/reclaim_count", 1), number("data/reclaim_bytes", gib), wrote / 2097152.);
}

static void store(const char *path, size_t size, bool flush) {
    int file = open(path, O_CREAT | O_WRONLY | O_TRUNC, 0644);
    bool whole = file >= 0;
    for (size_t done = 0; whole && done < size;) {
        size_t part = size - done < sizeof zeros ? size - done : sizeof zeros;
        ssize_t written = write(file, zeros, part);
        whole = written > 0;
        done += written;
    }
    if (whole && flush) whole = !fsync(file);
    if (file >= 0) close(file);
    if (whole) stored++;
    else refused++;
}

static void fill(void) {
    char path[256];
    unsigned count = 0;
    for (; unallocated() > 0.25; count++) {
        if (count % 1000 == 0) {
            snprintf(path, sizeof path, "%s/%u", root, count / 1000);
            mkdir(path, 0755);
        }
        snprintf(path, sizeof path, "%s/%u/%u", root, count / 1000, count);
        store(path, (1 + rand() % 4) << 20, count % 256 == 0);
    }
    sync();
    for (unsigned index = 0; index < count; index++) {
        if (rand() % 100 < KEPT) continue;
        snprintf(path, sizeof path, "%s/%u/%u", root, index / 1000, index);
        unlink(path);
    }
    sync();
    report("filled");
}

static void *build(void *worker) {
    unsigned number = (uintptr_t)worker, seed = number;
    char path[256];
    for (unsigned layer = 0; !finished; layer++) {
        snprintf(path, sizeof path, "%s/build-%u-%u", root, number, layer);
        mkdir(path, 0755);
        for (unsigned index = 0; index < LAYER && !finished; index++) {
            size_t size = rand_r(&seed) % 10 < 7 ? 600 + rand_r(&seed) % 1400 : 4096 << rand_r(&seed) % 8;
            snprintf(path, sizeof path, "%s/build-%u-%u/%u", root, number, layer, index);
            store(path, size, index % 100 == 0);
            if (pause_between) usleep(pause_between);
        }
        for (unsigned index = 0; layer % 3 == 2 && index < LAYER; index++) {
            snprintf(path, sizeof path, "%s/build-%u-%u/%u", root, number, layer - 1, index);
            unlink(path);
        }
    }
    return NULL;
}

static void *probe(void *unused) {
    char path[256];
    for (; !finished && probes < PROBES; probes++) {
        snprintf(path, sizeof path, "%s/probe-%u", root, probes % 64);
        unlink(path);
        double began = now();
        store(path, 4096, true);
        took[probes] = now() - began;
        usleep(50000);
    }
    return unused;
}

static void *watch(void *unused) {
    while (!finished) {
        DIR *tasks = opendir("/proc/self/task");
        for (struct dirent *task; (task = readdir(tasks));) {
            char path[300], stack[4096] = "";
            snprintf(path, sizeof path, "/proc/self/task/%s/stack", task->d_name);
            int file = open(path, O_RDONLY);
            if (file < 0) continue;
            if (read(file, stack, sizeof stack - 1) > 0) samples++;
            if (strstr(stack, "handle_reserve_ticket")) waiting++;
            close(file);
        }
        closedir(tasks);
        usleep(50000);
    }
    return unused;
}

static int longer(const void *left, const void *right) {
    double difference = *(const double *)left - *(const double *)right;
    return (difference > 0) - (difference < 0);
}

static void crowd(int share, int workers) {
    pthread_t threads[16];
    for (int worker = 0; worker < workers; worker++)
        pthread_create(threads + worker, NULL, build, (void *)(uintptr_t)worker);
    while (number("metadata/bytes_used", 1) * 100 < number("metadata/total_bytes", 1) * share) usleep(100000);
    finished = true;
    for (int worker = 0; worker < workers; worker++) pthread_join(threads[worker], NULL);
    sync();
    report("crowded");
}

static void run(int seconds, int workers) {
    pthread_t threads[18];
    report("before");
    pthread_create(threads, NULL, probe, NULL);
    pthread_create(threads + 1, NULL, watch, NULL);
    for (int worker = 0; worker < workers; worker++)
        pthread_create(threads + 2 + worker, NULL, build, (void *)(uintptr_t)worker);
    for (int passed = 20; passed <= seconds; passed += 20) {
        char when[16];
        sleep(20);
        snprintf(when, sizeof when, "%d s", passed);
        report(when);
    }
    finished = true;
    for (int thread = 0; thread < workers + 2; thread++) pthread_join(threads[thread], NULL);
    qsort(took, probes, sizeof *took, longer);
    printf("A small file took %.1f ms, 95%% of %u took under %.1f, 99%% under %.1f and the slowest %.1f\n",
        took[probes / 2] * 1e3, probes, took[probes * 95 / 100] * 1e3, took[probes * 99 / 100] * 1e3,
        took[probes - 1] * 1e3);
    printf("Stored %lu files, refused %lu, waited for metadata in %lu of %lu looks\n", (unsigned long)stored,
        (unsigned long)refused, (unsigned long)waiting, (unsigned long)samples);
}

int main(int count, char **arguments) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    if (count < 4) errx(2, "load ALLOCATION ROOT fill|crowd|SECONDS [SHARE|WORKERS] [PAUSE]");
    allocation = arguments[1];
    root = arguments[2];
    if (!strcmp(arguments[3], "fill")) {
        fill();
        return 0;
    }
    if (!strcmp(arguments[3], "crowd")) {
        crowd(atoi(arguments[4]), 8);
        return 0;
    }
    if (count > 5) pause_between = atoi(arguments[5]);
    run(atoi(arguments[3]), count > 4 ? atoi(arguments[4]) : 0);
    return 0;
}
