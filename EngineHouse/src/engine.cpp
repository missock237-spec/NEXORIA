#include "nexoria/engine.hpp"

#include <algorithm>
#include <cmath>
#include <sstream>

namespace nexoria {

WorldRuntime::WorldRuntime(WorldConfig config) : config_(config) {}

void WorldRuntime::tick(double dt_seconds) {
    if (!std::isfinite(dt_seconds) || dt_seconds < 0.0) return;
    accumulated_seconds_ += dt_seconds;
    constexpr double fixed_step = 1.0 / 30.0;
    while (accumulated_seconds_ >= fixed_step) {
        accumulated_seconds_ -= fixed_step;
        ++tick_count_;
        for (auto& player : players_) {
            player.position.y = std::max(0.0f, player.position.y);
            player.health = std::clamp(player.health, 0.0f, 100.0f);
        }
    }
}

void WorldRuntime::add_player(PlayerState player) { players_.push_back(player); }
const WorldConfig& WorldRuntime::config() const noexcept { return config_; }
const std::vector<PlayerState>& WorldRuntime::players() const noexcept { return players_; }
std::uint64_t WorldRuntime::tick_count() const noexcept { return tick_count_; }

ChunkCoord WorldRuntime::chunk_at(Vec3 position) const noexcept {
    return {static_cast<int>(std::floor(position.x / config_.chunk_size_m)),
            static_cast<int>(std::floor(position.z / config_.chunk_size_m))};
}

std::string engine_version() { return "Nexoria Engine 0.1.0 (headless core)"; }

std::string world_summary(const WorldRuntime& world) {
    std::ostringstream out;
    out << "seed=" << world.config().seed << " players=" << world.players().size()
        << " ticks=" << world.tick_count();
    return out.str();
}

} // namespace nexoria
