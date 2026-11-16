# Linux & OS

## A server has a high load average. How do you troubleshoot it?

Load average counts tasks that are **running or waiting** (on Linux that includes uninterruptible I/O wait, state `D`), so high load ≠ high CPU.

1. `uptime` / `top`: compare load to the number of CPUs (`nproc`). Load 16 on 16 cores is fine.
2. Split the cause:
   - CPU-bound: high `us`/`sy` in `top`, `mpstat -P ALL 1` shows saturated cores.
   - I/O-bound: high `wa`, processes in `D` state (`ps -eo state,pid,cmd | grep '^D'`), `iostat -xz 1` shows `%util` near 100 and high `await`.
   - Memory pressure: `free -m`, `vmstat 1` (`si`/`so` swapping), OOM messages in `dmesg`.
3. Find the culprit: `pidstat 1`, `iotop`, `ps aux --sort=-%cpu | head`.
4. Check the trend in monitoring: sudden spike (deploy, cron, backup) or slow growth (leak, traffic)?

**Follow-up:** What's the difference between `%util` and `await` in iostat, and why can `%util` be misleading on SSD/NVMe?

## What happens when you type a command in the shell and press Enter?

1. The shell reads the line, expands aliases, variables, globs and command substitutions.
2. It resolves the command: builtin → function → `$PATH` lookup (cached in a hash table).
3. It calls `fork()` (or `clone()`), creating a child that is a copy of the shell.
4. The child sets up redirections/pipes (`dup2`) and calls `execve()`, which replaces its memory with the new program; the kernel loads the ELF, maps it, the dynamic linker loads shared libraries.
5. The parent `wait()`s for the child (unless `&`), then stores the exit code in `$?`.

Signals (Ctrl+C sends SIGINT to the foreground process group), the TTY and job control sit on top of this.

**Follow-up:** Why is `cd` a builtin and not a separate binary?

## Explain processes, threads, zombies and orphans.

- **Process:** an instance of a program with its own virtual address space, file descriptors and PID.
- **Thread:** a schedulable unit inside a process; threads share memory and FDs (on Linux both are tasks created by `clone()` with different flags).
- **Zombie (`Z`):** a process that exited but whose parent hasn't called `wait()` yet; only the PID and exit status remain. Many zombies mean a buggy parent; fix the parent or kill it so PID 1 reaps them.
- **Orphan:** a running process whose parent died; it's re-parented to PID 1 (or a subreaper), which reaps it on exit.

In containers this matters: if your app runs as PID 1 and doesn't reap children, zombies accumulate. Use `tini` / `docker run --init` or `shareProcessNamespace`.

**Follow-up:** How does a container's PID 1 handle SIGTERM differently from a normal process?

## The disk is full but `du` shows much less usage. Why?

Most often a process still holds a **deleted file open** (classic: a log file rotated with `rm` while the app keeps writing). Space is freed only when the last FD closes.

- Find it: `lsof +L1` or `lsof | grep deleted`.
- Fix: restart/reload the process, or truncate via `/proc/<pid>/fd/<n>` (`: > /proc/123/fd/4`).
- Prevent: logrotate with `copytruncate` or signal the app to reopen logs.

Other causes: **inode exhaustion** (`df -i` at 100% with millions of small files), reserved blocks for root (ext4 5%), data hidden under a mount point, or overlay/container layers.

**Follow-up:** How would you find what consumes inodes?

## How do you debug a service that won't start under systemd?

1. `systemctl status myapp` (last log lines, exit code, which `Exec` line failed).
2. `journalctl -u myapp -b --no-pager -n 100` and `-f` while restarting.
3. Check the unit: `systemctl cat myapp`, look at `User=`, `WorkingDirectory=`, `EnvironmentFile=`, `ExecStart` path and quoting.
4. Dependencies and ordering: `After=`/`Requires=`, `systemctl list-dependencies`.
5. Reproduce manually as the same user with the same environment: `sudo -u app env $(cat /etc/app.env) /usr/bin/app`.
6. Restart loops: `Restart=`, `StartLimitBurst`; reset with `systemctl reset-failed`.
7. SELinux/AppArmor denials (`ausearch -m avc`, `dmesg`).

**Follow-up:** What's the difference between `Type=simple`, `forking` and `notify`?

## How does the Linux OOM killer work, and how do you deal with OOM kills?

When memory can't be reclaimed, the kernel picks the process with the highest **oom_score** (mostly memory usage, adjusted by `oom_score_adj` from -1000 to 1000) and kills it with SIGKILL. In cgroups (containers, Kubernetes limits) the OOM is scoped to the cgroup: exceeding `memory.max` kills a process in that container (`OOMKilled`, exit code 137).

Investigate: `dmesg -T | grep -i -E 'killed process|out of memory'`, container status, memory graphs before the kill (leak vs spike).

Fix: right-size limits from real usage (p95/p99), fix leaks, tune runtime heap (JVM `-XX:MaxRAMPercentage`, Go `GOMEMLIMIT`), protect critical daemons with negative `oom_score_adj`.

**Follow-up:** Why can a pod be OOMKilled even though the node has free memory?

## Explain file permissions, setuid and capabilities.

- `rwx` for user/group/other; on directories `x` means traverse, `r` list, `w` create/delete entries.
- `umask` removes bits from defaults (022 → files 644, dirs 755).
- **setuid** on an executable runs it with the file owner's UID (e.g. `passwd`); **setgid** on a directory makes new files inherit the group; **sticky** on `/tmp` prevents deleting others' files.
- **Capabilities** split root's power into pieces (`CAP_NET_BIND_SERVICE`, `CAP_SYS_ADMIN`...). Prefer granting one capability over running as root: `setcap cap_net_bind_service=+ep ./server`, or in Kubernetes `securityContext.capabilities.drop: ["ALL"]` and add only what's needed.

**Follow-up:** Why is `CAP_SYS_ADMIN` considered "the new root"?
