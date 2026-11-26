#include "nexoria/client_scene.hpp"
#include <iostream>

int main() {
    nexoria::WorldRuntime world;
    world.add_player({1, {0.0f, 2.0f, 0.0f}, {}, 100.0f});
    world.set_player_command(1, {0.0f, 1.0f, true});
    world.tick(1.0 / 30.0);
    nexoria::ClientScene scene;
    scene.sync(world);
    const auto chunk = world.chunk_at(world.players().front().position);
    std::cout << "NEXORIA Adventure client core\n"
              << "chunk=" << chunk.x << "," << chunk.z << "\n"
              << "visible_chunks=" << scene.visible_chunks().size() << "\n"
              << "camera=" << scene.camera().position.x << ","
              << scene.camera().position.y << ","
              << scene.camera().position.z << "\n";
    return 0;
}
