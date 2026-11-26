FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential cmake ninja-build ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY . .
RUN cmake -S EngineHouse -B /build -G Ninja -DCMAKE_BUILD_TYPE=Release \
 && cmake --build /build --parallel \
 && ctest --test-dir /build --output-on-failure

FROM ubuntu:24.04 AS runtime
COPY --from=build /build/nexoria_server /usr/local/bin/nexoria_server
ENTRYPOINT ["/usr/local/bin/nexoria_server"]
