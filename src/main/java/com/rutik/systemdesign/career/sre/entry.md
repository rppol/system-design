# SRE, DevOps, and platform: new graduate

You finished the base, or you come from another track. At the end, you can rebuild a server and find a fault aloud. We estimate 300 to 600 hours, 95 of them in the tasks.

**Every week until "Coding, new graduate" passes** (6 hours): solve four new problems and repeat two that you missed. Follow the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).

## Three names

| Name | The work | In interviews |
|---|---|---|
| SRE | Uptime and outages | Code, Linux, networks, troubleshooting |
| DevOps | Releases and cloud setup | Kubernetes, Terraform, CI/CD |
| Platform | Internal tools | Code, tools, design |

This split is from one course seller. Companies mix the names, so read the duties. Google has two SRE paths: this page is for systems, and the software path is close to backend. Meta starts with a Linux quiz.

## Server that you can rebuild

`sre-box` build, AI on, needs a network

Pass when all three are true:

- You deleted the server, and one command built it again with its data in 15 minutes.
- It was online for 14 days with a check each minute, and you know the cause of each failure.
- You explained the path from address to process to an engineer for 20 minutes, without AI.

Tasks:

1. **Serve one page** (13 hours): a program that saves notes, behind nginx, in a [Multipass](https://canonical.com/multipass/docs/latest/how-to-guides/install-multipass/) machine on your laptop, with 1 GB. Ask an engineer now for the 20 minutes.
2. **Explain each layer** (12 hours): command output for the name, the connection, the process, and its open files. Read [Networking: Diagnosing DNS](../../devops/networking_for_devops/networking_for_devops.md) and [Linux: Inspecting a process](../../devops/linux_and_os_fundamentals/linux_and_os_fundamentals.md).
3. **Write it as code** (15 hours): one Ansible file, and a second run that changes nothing. Read [Configuration: Ansible playbook](../../devops/configuration_management/configuration_management.md).
4. **Delete it** (8 hours): a new server with the old notes, after `multipass delete --purge`. Read [Shell: silently produced empty backups](../../devops/shell_scripting_and_automation/shell_scripting_and_automation.md).
5. **Put it online** (14 hours): a public server where only you can save, and another that checks it. The [Google Cloud trial](https://docs.cloud.google.com/free/docs/free-cloud-features) gives 300 US dollars for 90 days, and needs a card. Do not upgrade. Delete the project afterwards.

## Script on a large log

`sre-script` timed, 45 minutes, AI off

Pass when both are true on two days:

- You ran it only in the last ten minutes. Google and Meta do not let you run it, in one guide.
- The answer is right on a log of 1 GB with broken lines, with less than 100 MB of memory.

Tasks:

1. **Make the log** (3 hours): a program that writes the lines and counts the right answers.
2. **Do six with the clock** (11 hours): six scripts, such as the busiest addresses, or equal files. Read [Missing Semester: shell](https://missing.csail.mit.edu/2026/course-shell/).

## Broken server, aloud

`sre-fault` timed, 30 minutes, AI off

Pass when all three are true on three days:

- You named the cause, and `answer.txt` agrees.
- Before each command, the recording has what you expected.
- The server answers `ok` again.

Tasks:

1. **Do six rounds** (10 hours): six recordings on the server below, and the slowest step of each.
2. **Get other faults** (3 hours): eight new ones in `break.sh`, from a friend. The friend reads those of an AI tool first.
3. **Repair other servers** (6 hours): five from [SadServers](https://sadservers.com/scenarios). "Saint John" needs no account, and "Cordoba" an email address.

## Setup for the broken server

We ran all five faults on a Mac. A repair and a reset each brought the server back. It took 17 MB of memory and 360 MB of disk. Nobody tried the timed tasks. Docker Desktop, free for personal use, needs 4 GB on a Mac, or 8 GB and WSL on Windows.

```bash
mkdir -p outage && cd outage
cat > app.py <<'END'
from http.server import *
class App(BaseHTTPRequestHandler):
    def do_GET(self):
        with open("/data/visits", "a") as f:
            f.write(self.path.ljust(4096))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok\n")
ThreadingHTTPServer(("", 9000), App).serve_forever()
END
cat > Dockerfile <<'END'
FROM debian:13
RUN apt-get update && apt-get install -y nginx python3 procps lsof iproute2 curl
COPY app.py /
CMD echo "server { listen 80; location / { proxy_pass http://app:9000; proxy_read_timeout 5; proxy_connect_timeout 5; } }" > /etc/nginx/sites-enabled/default; nginx; python3 /app.py 2> /var/log/app.log & sleep infinity
END
cat > break.sh <<'END'
faults=(
"pkill -STOP python3"
"echo 10.9.9.9 app > /etc/hosts; nginx -s reload"
"sed -i s/9000/9001/ /etc/nginx/sites-enabled/default; nginx -s reload"
"head -c 40M /dev/zero > /data/core"
"nginx -s stop"
)
f=${faults[RANDOM % ${#faults[@]}]}
echo "$f" > answer.txt
docker restart -t 0 outage
sleep 2
docker exec -d outage bash -c "$f"
END
docker build -t outage .
docker run -d --name outage --add-host app:127.0.0.1 --tmpfs /data:size=32m -p 127.0.0.1:8080:80 outage
```

1. To reset and break it, run `bash break.sh`.
2. To test it, run `curl -m 7 localhost:8080`. To work inside, run `docker exec -it outage bash`.
3. To remove it, run `docker rm -f outage; docker rmi outage`, and delete the folder. `docker builder prune` clears the build cache of all projects.

## The same in every track

- [Coding, new graduate](../base/rounds.md): `coding-entry`
- [Stories, new graduate](../base/rounds.md): `stories-entry`
- [Mock, new graduate](../base/rounds.md): `mock-entry`

## When to apply

1. If you are a student, first read "When to apply" in [Backend: new graduate](../backend/entry.md) for internships and dates.
2. Apply for backend posts too, and do "Bug in unknown code" in [Backend: new graduate](../backend/entry.md). In one US count, 2.9% of platform posts were for beginners, the lowest share.
3. Start after "Delete it" and one passed coding day.

## Sources

- [The three names](https://www.designgurus.io/blog/devops-vs-sre-vs-platform-engineer-interview) (guide that sells a course, 2026-12)
- [Google](https://prepfully.com/interview-guides/google-site-reliability-engineer.md) and [Meta](https://prepfully.com/interview-guides/meta-production-engineer.md) rounds (guide, 2026-12)
- [Entry level posts](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)

Next: [SRE: new graduate to mid](mid.md)
