#include <linux/bpf.h>

#define SEC(name) __attribute__((section(name), used))
#define __uint(name, value) int (*name)[value]
#define __type(name, value) typeof(value) *name
#define CORE __attribute__((preserve_access_index))

#define EPERM 1
#define PROT_EXEC 0x4
#define FMODE_BACKING (1 << 24)
#define DEPTH 32
#define NAME 60
#define MISSING 0xffffffff
#define EVERYONE 1
#define FILE_TYPE 0170000
#define REGULAR_FILE 0100000
#define WRITABLE_BY_OTHERS 022
#define READ_ONLY 1
#define RULE 0

typedef struct {
	__u32 val;
} kuid_t;

struct task_struct {
	kuid_t loginuid;
} CORE;

struct qstr {
	const unsigned char *name;
} CORE;

struct inode {
	kuid_t i_uid;
	unsigned short i_mode;
} CORE;

struct super_block {
	__u32 s_dev;
} CORE;

struct dentry {
	struct dentry *d_parent;
	struct qstr d_name;
	struct inode *d_inode;
	struct super_block *d_sb;
} CORE;

struct path {
	struct dentry *dentry;
} CORE;

struct file {
	unsigned int f_mode;
	struct path f_path;
} CORE;

/* What a mapping of a file on an overlay holds: `file` is the one in the layer below, and
 * `user_path` where it was opened. */
struct backing_file {
	struct file file;
	struct path user_path;
} CORE;

struct linux_binprm {
	struct file *file;
} CORE;

struct vm_area_struct {
	struct file *vm_file;
} CORE;

/* A folder or file named `name` inside the place numbered `parent`. */
struct __attribute__((aligned(8))) step {
	char name[NAME];
	__u32 parent;
};

/* `blocked` holds a bit for everyone the place is blocked for: EVERYONE, and one for each way
 * an account can be confined. */
struct place {
	__u32 id;
	__u32 blocked;
};

/* A folder whose every child is an app named by the child's name, such as Flatpak's `app`. */
struct mark {
	__u32 id;
	__u32 apps;
};

struct app {
	__u32 blocked;
	__u32 allowed;
};

static void *(*bpf_map_lookup_elem)(void *map, const void *key) = (void *)BPF_FUNC_map_lookup_elem;
static long (*bpf_probe_read_kernel)(void *dst, __u32 size, const void *src) = (void *)BPF_FUNC_probe_read_kernel;
static long (*bpf_probe_read_kernel_str)(void *dst, __u32 size, const void *src) =
	(void *)BPF_FUNC_probe_read_kernel_str;
static __u64 (*bpf_get_current_uid_gid)(void) = (void *)BPF_FUNC_get_current_uid_gid;
static __u64 (*bpf_get_current_task)(void) = (void *)BPF_FUNC_get_current_task;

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
	__uint(max_entries, 64);
	__type(key, struct step);
	__type(value, struct mark);
} marks SEC(".maps");

struct {
	__uint(type, BPF_MAP_TYPE_HASH);
	__uint(max_entries, 4096);
	__type(key, char[NAME]);
	__type(value, struct app);
} apps SEC(".maps");

struct {
	__uint(type, BPF_MAP_TYPE_HASH);
	__uint(max_entries, 1024);
	__type(key, __u32);
	__type(value, __u32);
} confined SEC(".maps");

/* The filesystems the system's own programs are on, by device: READ_ONLY for one nothing
 * can change, or 0 for a writable one, where only what root alone can change counts. */
struct {
	__uint(type, BPF_MAP_TYPE_HASH);
	__uint(max_entries, 16);
	__type(key, __u32);
	__type(value, __u32);
} filesystems SEC(".maps");

/* At RULE, the bits of those who may run only the system's own programs. */
struct {
	__uint(type, BPF_MAP_TYPE_HASH);
	__uint(max_entries, 1);
	__type(key, __u32);
	__type(value, __u32);
} system_only SEC(".maps");

/* Who's running: the bits of the places blocked for them, and those of the ways they're
 * confined, or none at all for root and administrators who aren't confined. */
struct runner {
	__u32 mask;
	__u32 confined;
};

static __always_inline __u32 confinement(__u32 uid)
{
	__u32 *bits = bpf_map_lookup_elem(&confined, &uid);
	return bits ? *bits : 0;
}

/* A program is held to the user ID it runs under and to the account that signed in, which it
 * keeps under the IDs that account can take on in a user namespace. */
static __always_inline int identify(struct runner *runner)
{
	__u32 uid = bpf_get_current_uid_gid();
	if (uid == 0)
		return 0;
	kuid_t account = {};
	READ(account, ((struct task_struct *)bpf_get_current_task())->loginuid);
	runner->confined = confinement(uid) | confinement(account.val);
	runner->mask = EVERYONE | runner->confined;
	return runner->confined || !(bpf_map_lookup_elem(&administrators, &uid) ||
				     bpf_map_lookup_elem(&administrators, &account.val));
}

static __always_inline int app_blocked(const char *name, struct runner *runner)
{
	struct app *app = bpf_map_lookup_elem(&apps, name);
	if (!app)
		return runner->confined != 0;
	return (app->blocked & runner->mask) || (runner->confined & ~app->allowed);
}

/* Walks from the file up to the root of its filesystem, then down again through the places
 * on the list and the folders that hold apps: reaching a place blocked for the runner, or an
 * app in such a folder that's blocked for them or not allowed them, keeps the file from
 * running. */
static __always_inline int blocked(struct dentry *dentry, struct runner *runner)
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
	if (depth == DEPTH && runner->confined)
		return 1;
	__u32 node = depth < DEPTH ? 0 : MISSING;
	__u32 folder = 0;
	__u32 in_apps = 0;
	struct step step;
	for (int k = 0; k < DEPTH; k++) {
		int i = depth - 1 - k;
		if (i < 0 || i >= DEPTH)
			break;
		const unsigned char *text = 0;
		READ(text, ((struct dentry *)chain[i])->d_name.name);
		__builtin_memset(&step, 0, sizeof(step));
		if (bpf_probe_read_kernel_str(step.name, NAME, text) < 0)
			return 1;
		if (in_apps && app_blocked(step.name, runner))
			return 1;
		step.parent = folder;
		struct mark *mark = bpf_map_lookup_elem(&marks, &step);
		if (!mark && folder) {
			step.parent = 0;
			mark = bpf_map_lookup_elem(&marks, &step);
		}
		folder = mark ? mark->id : 0;
		in_apps = mark ? mark->apps : 0;
		if (node == MISSING)
			continue;
		step.parent = node;
		struct place *place = bpf_map_lookup_elem(&places, &step);
		if (place && (place->blocked & runner->mask))
			return 1;
		node = place ? place->id : MISSING;
	}
	return 0;
}

static __always_inline int held_to_system(struct runner *runner)
{
	__u32 rule = RULE;
	__u32 *held = bpf_map_lookup_elem(&system_only, &rule);
	return held && (*held & runner->mask);
}

/* Whether a regular file is one of the system's own programs: on a read-only filesystem the
 * system runs from, or on its writable one inside folders nobody but root can change. */
static __always_inline int from_system(struct dentry *dentry)
{
	struct super_block *sb = 0;
	READ(sb, dentry->d_sb);
	__u32 device = 0;
	READ(device, sb->s_dev);
	__u32 *kind = bpf_map_lookup_elem(&filesystems, &device);
	if (!kind)
		return 0;
	if (*kind == READ_ONLY)
		return 1;
	for (int i = 0; i < DEPTH; i++) {
		struct inode *inode = 0;
		READ(inode, dentry->d_inode);
		if (!inode)
			return 0;
		kuid_t owner = {};
		unsigned short mode = 0;
		READ(owner, inode->i_uid);
		READ(mode, inode->i_mode);
		if (owner.val || (mode & WRITABLE_BY_OTHERS))
			return 0;
		struct dentry *parent = 0;
		READ(parent, dentry->d_parent);
		if (!parent || parent == dentry)
			return 1;
		dentry = parent;
	}
	return 0;
}

static __always_inline int regular(struct dentry *dentry)
{
	struct inode *inode = 0;
	READ(inode, dentry->d_inode);
	unsigned short mode = 0;
	if (inode)
		READ(mode, inode->i_mode);
	return (mode & FILE_TYPE) == REGULAR_FILE;
}

static __always_inline int checked(struct file *file)
{
	struct runner runner;
	if (!file || !identify(&runner))
		return 0;
	unsigned int mode = 0;
	READ(mode, file->f_mode);
	struct dentry *dentry = 0;
	if (mode & FMODE_BACKING)
		READ(dentry, ((struct backing_file *)file)->user_path.dentry);
	else
		READ(dentry, file->f_path.dentry);
	if (!dentry)
		return 0;
	if (held_to_system(&runner) && regular(dentry) && !from_system(dentry))
		return -EPERM;
	return blocked(dentry, &runner) ? -EPERM : 0;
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

SEC("lsm/file_mprotect")
int check_mprotect(unsigned long long *ctx)
{
	int previous = ctx[3];
	if (previous)
		return previous;
	if (!(ctx[2] & PROT_EXEC))
		return 0;
	struct vm_area_struct *vma = (void *)ctx[0];
	struct file *file = 0;
	READ(file, vma->vm_file);
	return checked(file);
}

char LICENSE[] SEC("license") = "GPL";
