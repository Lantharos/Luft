#include <linux/bpf.h>

#define SEC(name) __attribute__((section(name), used))
#define __uint(name, value) int (*name)[value]
#define __type(name, value) typeof(value) *name
#define CORE __attribute__((preserve_access_index))

#define EPERM 1
#define PROT_EXEC 0x4
#define DEPTH 32
#define NAME 60
#define MISSING 0xffffffff
#define FLATPAK 0x006b617074616c66ULL
#define APP 0x00707061U

struct qstr {
	const unsigned char *name;
} CORE;

struct dentry {
	struct dentry *d_parent;
	struct qstr d_name;
} CORE;

struct path {
	struct dentry *dentry;
} CORE;

struct file {
	struct path f_path;
} CORE;

struct linux_binprm {
	struct file *file;
} CORE;

/* A folder or file named `name` inside the place numbered `parent`. */
struct __attribute__((aligned(8))) step {
	char name[NAME];
	__u32 parent;
};

struct place {
	__u32 id;
	__u32 blocked;
};

static void *(*bpf_map_lookup_elem)(void *map, const void *key) = (void *)BPF_FUNC_map_lookup_elem;
static long (*bpf_probe_read_kernel)(void *dst, __u32 size, const void *src) = (void *)BPF_FUNC_probe_read_kernel;
static long (*bpf_probe_read_kernel_str)(void *dst, __u32 size, const void *src) =
	(void *)BPF_FUNC_probe_read_kernel_str;
static __u64 (*bpf_get_current_uid_gid)(void) = (void *)BPF_FUNC_get_current_uid_gid;

#define READ(destination, source)                                                                  \
	bpf_probe_read_kernel(&(destination), sizeof(destination), __builtin_preserve_access_index(&(source)))

struct {
	__uint(type, BPF_MAP_TYPE_HASH);
	__uint(max_entries, 1024);
	__type(key, __u32);
	__type(value, __u8);
} administrators SEC(".maps");

struct {
	__uint(type, BPF_MAP_TYPE_HASH);
	__uint(max_entries, 16384);
	__type(key, struct step);
	__type(value, struct place);
} places SEC(".maps");

struct {
	__uint(type, BPF_MAP_TYPE_HASH);
	__uint(max_entries, 1024);
	__type(key, char[NAME]);
	__type(value, __u8);
} flatpaks SEC(".maps");

enum seen { NOTHING, IN_FLATPAK, IN_APPS };

static __always_inline int exempt(void)
{
	__u32 uid = bpf_get_current_uid_gid();
	return uid == 0 || bpf_map_lookup_elem(&administrators, &uid);
}

/* Walks from the file up to the root of its filesystem, then down again through the places
 * on the list: reaching one that's blocked, or a folder named after a blocked app in a
 * Flatpak `app` folder, keeps the file from running. */
static __always_inline int blocked(struct dentry *dentry)
{
	__u64 chain[DEPTH];
	int depth = 0;
	for (int i = 0; i < DEPTH; i++) {
		struct dentry *parent = 0;
		READ(parent, dentry->d_parent);
		if (!parent || parent == dentry)
			break;
		chain[i] = (__u64)dentry;
		depth = i + 1;
		dentry = parent;
	}
	__u32 node = depth < DEPTH ? 0 : MISSING;
	enum seen seen = NOTHING;
	struct step step;
	for (int k = 0; k < DEPTH; k++) {
		int i = depth - 1 - k;
		if (i < 0 || i >= DEPTH)
			break;
		const unsigned char *text = 0;
		READ(text, ((struct dentry *)chain[i])->d_name.name);
		__builtin_memset(&step, 0, sizeof(step));
		if (bpf_probe_read_kernel_str(step.name, NAME, text) < 0)
			return 0;
		if (seen == IN_APPS && bpf_map_lookup_elem(&flatpaks, step.name))
			return 1;
		__u64 word = *(__u64 *)step.name;
		seen = word == FLATPAK ? IN_FLATPAK : seen == IN_FLATPAK && (__u32)word == APP ? IN_APPS : NOTHING;
		if (node == MISSING)
			continue;
		step.parent = node;
		struct place *place = bpf_map_lookup_elem(&places, &step);
		if (place && place->blocked)
			return 1;
		node = place ? place->id : MISSING;
	}
	return 0;
}

static __always_inline int checked(struct file *file)
{
	if (!file || exempt())
		return 0;
	struct dentry *dentry = 0;
	READ(dentry, file->f_path.dentry);
	return dentry && blocked(dentry) ? -EPERM : 0;
}

SEC("lsm/bprm_check_security")
int check_exec(unsigned long long *ctx)
{
	int previous = ctx[1];
	if (previous)
		return previous;
	struct linux_binprm *bprm = (void *)ctx[0];
	struct file *file = 0;
	READ(file, bprm->file);
	return checked(file);
}

SEC("lsm/mmap_file")
int check_mapping(unsigned long long *ctx)
{
	int previous = ctx[4];
	if (previous)
		return previous;
	if (!(ctx[2] & PROT_EXEC))
		return 0;
	return checked((struct file *)ctx[0]);
}

char LICENSE[] SEC("license") = "GPL";
