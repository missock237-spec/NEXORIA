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
            const auto command_it = commands_.find(player.id);
            const PlayerCommand command = command_it == commands_.end() ? PlayerCommand{} : command_it->second;
            const float input_length = std::sqrt(command.move_x * command.move_x + command.move_z * command.move_z);
            const float input_scale = input_length > 1.0f ? 1.0f / input_length : 1.0f;
            const float speed = command.sprint ? 8.0f : 5.0f;
            player.velocity.x = command.move_x * input_scale * speed;
            player.velocity.z = command.move_z * input_scale * speed;
            player.velocity.y -= 22.0f * static_cast<float>(fixed_step);
            player.position.x += player.velocity.x * static_cast<float>(fixed_step);
            player.position.y += player.velocity.y * static_cast<float>(fixed_step);
            player.position.z += player.velocity.z * static_cast<float>(fixed_step);
            if (player.position.y <= 0.0f) {
                player.position.y = 0.0f;
                player.velocity.y = 0.0f;
            }
            player.position.y = std::max(0.0f, player.position.y);
            player.health = std::clamp(player.health, 0.0f, 100.0f);
        }
    }
}

void WorldRuntime::add_player(PlayerState player) { players_.push_back(player); }
void WorldRuntime::set_player_command(std::uint64_t player_id, PlayerCommand command) {
    command.move_x = std::clamp(command.move_x, -1.0f, 1.0f);
    command.move_z = std::clamp(command.move_z, -1.0f, 1.0f);
    commands_[player_id] = command;
}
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
