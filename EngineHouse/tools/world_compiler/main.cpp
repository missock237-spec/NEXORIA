#include "nexoria/engine.hpp"

#include <filesystem>
#include <iostream>
#include <string>

int main(int argc, char** argv) {
    std::filesystem::path world = argc > 1 ? argv[1] : "WorldData";
    if (!std::filesystem::exists(world)) {
        std::cerr << "WorldData introuvable: " << world << "\n";
        return 2;
    }
    const auto files = std::distance(std::filesystem::recursive_directory_iterator(world), {});
    std::cout << "Nexoria World Compiler\n"
              << "source=" << world << " files=" << files << "\n"
              << "seed=0x4E455852 chunks=256x256\n";
    return 0;
}
