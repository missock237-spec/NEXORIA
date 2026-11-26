#include "nexoria/engine.hpp"

#include <chrono>
#include <cstdlib>
#include <iostream>
#include <string>
#include <thread>

int main(int argc, char** argv) {
    int ticks = 0;
    for (int i = 1; i + 1 < argc; ++i) {
        if (std::string(argv[i]) == "--ticks") ticks = std::atoi(argv[++i]);
    }

    nexoria::WorldRuntime world;
    world.add_player({1, {0.0f, 1.0f, 0.0f}, {}, 100.0f});
    world.set_player_command(1, {0.0f, 1.0f, false});
    std::cout << nexoria::engine_version() << "\n";
    if (ticks > 0) {
        for (int i = 0; i < ticks; ++i) world.tick(1.0 / 30.0);
        std::cout << nexoria::world_summary(world) << "\n";
        return 0;
    }
    for (;;) {
        world.tick(1.0 / 30.0);
        std::this_thread::sleep_for(std::chrono::milliseconds(33));
    }
}
