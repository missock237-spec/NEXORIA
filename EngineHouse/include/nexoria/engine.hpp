#pragma once

#include <cstdint>
#include <string>
#include <unordered_map>
#include <vector>

namespace nexoria {

struct Vec3 { float x{}; float y{}; float z{}; };
struct ChunkCoord { int x{}; int z{}; };

struct WorldConfig {
    std::uint32_t seed{0x4E455852u};
    float chunk_size_m{256.0f};
    int world_chunks{256};
};

struct PlayerState {
    std::uint64_t id{};
    Vec3 position{};
    Vec3 velocity{};
    float health{100.0f};
};

struct PlayerCommand {
    float move_x{};
    float move_z{};
    bool sprint{false};
};

class WorldRuntime {
public:
    explicit WorldRuntime(WorldConfig config = {});
    void tick(double dt_seconds);
    void add_player(PlayerState player);
    void set_player_command(std::uint64_t player_id, PlayerCommand command);
    [[nodiscard]] const WorldConfig& config() const noexcept;
    [[nodiscard]] const std::vector<PlayerState>& players() const noexcept;
    [[nodiscard]] std::uint64_t tick_count() const noexcept;
    [[nodiscard]] ChunkCoord chunk_at(Vec3 position) const noexcept;

private:
    WorldConfig config_;
    std::vector<PlayerState> players_;
    std::unordered_map<std::uint64_t, PlayerCommand> commands_;
    std::uint64_t tick_count_{0};
    double accumulated_seconds_{0.0};
};

std::string engine_version();
std::string world_summary(const WorldRuntime& world);

} // namespace nexoria
