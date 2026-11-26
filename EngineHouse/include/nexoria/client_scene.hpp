#pragma once

#include "nexoria/engine.hpp"

#include <vector>

namespace nexoria {

struct CameraState {
    Vec3 position{0.0f, 5.5f, -8.0f};
    Vec3 target{0.0f, 1.4f, 0.0f};
    float field_of_view_degrees{60.0f};
};

struct VisibleChunk {
    ChunkCoord coord{};
    int lod{2};
};

class ClientScene {
public:
    explicit ClientScene(int active_radius_chunks = 2);

    void sync(const WorldRuntime& world);
    [[nodiscard]] const CameraState& camera() const noexcept;
    [[nodiscard]] const std::vector<VisibleChunk>& visible_chunks() const noexcept;

private:
    int active_radius_chunks_;
    CameraState camera_{};
    std::vector<VisibleChunk> visible_chunks_;
};

} // namespace nexoria
