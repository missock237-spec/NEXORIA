#include "nexoria/client_scene.hpp"

#include <algorithm>
#include <cstdlib>

namespace nexoria {

ClientScene::ClientScene(int active_radius_chunks)
    : active_radius_chunks_(std::max(0, active_radius_chunks)) {}

void ClientScene::sync(const WorldRuntime& world) {
    visible_chunks_.clear();
    if (world.players().empty()) return;

    const PlayerState& player = world.players().front();
    const ChunkCoord center = world.chunk_at(player.position);
    camera_.target = {player.position.x, player.position.y + 1.4f, player.position.z};
    camera_.position = {player.position.x, player.position.y + 5.5f, player.position.z - 8.0f};

    const int max_chunk = world.config().world_chunks - 1;
    for (int z = -active_radius_chunks_; z <= active_radius_chunks_; ++z) {
        for (int x = -active_radius_chunks_; x <= active_radius_chunks_; ++x) {
            const int chunk_x = center.x + x;
            const int chunk_z = center.z + z;
            if (chunk_x < 0 || chunk_z < 0 || chunk_x > max_chunk || chunk_z > max_chunk) continue;
            const int distance = std::max(std::abs(x), std::abs(z));
            const int lod = distance <= 1 ? 0 : (distance <= 2 ? 1 : 2);
            visible_chunks_.push_back({{chunk_x, chunk_z}, lod});
        }
    }
}

const CameraState& ClientScene::camera() const noexcept { return camera_; }

const std::vector<VisibleChunk>& ClientScene::visible_chunks() const noexcept {
    return visible_chunks_;
}

} // namespace nexoria
