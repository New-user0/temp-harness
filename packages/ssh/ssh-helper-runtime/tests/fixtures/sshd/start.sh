#!/bin/sh
set -eu
ssh-keygen -q -t ed25519 -N '' -f /etc/ssh/ssh_host_ed25519_key
install -d -m 700 -o orbit -g orbit /home/orbit/.ssh
install -m 600 -o orbit -g orbit /fixture-key.pub /home/orbit/.ssh/authorized_keys
install -d -m 700 -o orbit -g orbit /home/orbit/workspace
exec /usr/sbin/sshd -D -e -f /etc/ssh/sshd_config
