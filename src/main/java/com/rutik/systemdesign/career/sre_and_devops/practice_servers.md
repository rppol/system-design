# Practice servers

Two small setups for the [SRE and DevOps path](sre_and_devops.md): a broken Linux server, and a broken service in Kubernetes. Each has a script that picks a fault at random and hides its name in `answer.txt`.

## Broken Linux server

One container holds nginx and a small Python app. It needs Docker, 17 MB of memory, and 360 MB of disk. Docker Desktop is free for personal use, and needs 4 GB on a Mac, or 8 GB and WSL on Windows. The author ran all five faults, repairs, and resets on a Mac.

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
2. To test it, run `curl -m 7 localhost:8080`. A healthy server answers `ok`.
3. To work inside, run `docker exec -it outage bash`.
4. To remove it, run `docker rm -f outage; docker rmi outage`, and delete the folder.

A round takes 30 minutes. Say aloud what each command should show before it runs. The round is good when the named cause agrees with `answer.txt`, and the server answers `ok` again.

A friend can add new faults to `break.sh`. For other servers, use [SadServers](https://sadservers.com/scenarios). "Saint John" needs no account.

## Broken service in Kubernetes

A shop runs in a local cluster, and a small client asks for it once each second. It needs Docker with about 4 GB of memory (an estimate), `kubectl`, and [kind](https://kind.sigs.k8s.io/docs/user/quick-start/). Kubernetes itself asks for [2 GB or more](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/install-kubeadm/). The author ran the setup on a Mac, and did not test the faults.

```bash
mkdir -p outage-k8s && cd outage-k8s
k() { kubectl --context kind-outage "$@"; }
kind create cluster --name outage
k create deployment shop --image=stefanprodan/podinfo:7.1.0 --port=9898
k patch deployment shop -p '{"spec":{"strategy":{"type":"Recreate","rollingUpdate":null}}}'
k expose deployment shop --port=80 --target-port=9898
k run user --image=curlimages/curl -- sh -c 'while sleep 1; do curl -s -m 2 -o /dev/null -w "%{http_code}\n" http://shop; done'
cat > break.sh <<'END'
k() { kubectl --context kind-outage "$@"; }
faults=(
"k set selector service/shop app=shop2"
"k set resources deployment/shop --limits=memory=6Mi"
"k set image deployment/shop podinfo=stefanprodan/podinfo:7.1.9"
"k set env deployment/shop PODINFO_PORT=9999"
"k cordon outage-control-plane; k delete pod -l app=shop"
"k scale deployment/coredns -n kube-system --replicas=0"
)
f=${faults[RANDOM % ${#faults[@]}]}
echo "$f" > answer.txt
eval "$f" > /dev/null 2>&1
END
```

1. Work only with `k`, because it cannot reach another cluster. kind changes the default of `kubectl`, so select the old context again afterwards.
2. To see what the user gets, run `k logs user -f --timestamps`.
3. To break it, run `bash break.sh`.
4. After each session, run `kind delete cluster --name outage`.

A round takes 45 minutes. In the first ten minutes, write to the users: what fails, since when, and when the next message comes. Try a quick way back before the cause is clear. The round is good when the shop answers 200 again, and the named cause agrees with `answer.txt`.

## Sources for the practice servers

- [kind quick start](https://kind.sigs.k8s.io/docs/user/quick-start/) and [Kubernetes requirements](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/install-kubeadm/) (official, 2026-12)
- [SadServers scenarios](https://sadservers.com/scenarios) (official, 2026-12)
