#include "nexoria/engine.hpp"
#include <iostream>

int main() {
    nexoria::WorldRuntime world;
    world.add_player({1, {0.0f, 2.0f, 0.0f}, 100.0f});
    world.tick(1.0 / 30.0);
    const auto chunk = world.chunk_at(world.players().front().position);
    std::cout << "NEXORIA Adventure client core\n"
              << "chunk=" << chunk.x << "," << chunk.z << "\n";
    return 0;
}
