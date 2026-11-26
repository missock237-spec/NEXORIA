cmake_minimum_required(VERSION 3.20)
project(NexoriaEngine VERSION 0.1.0 LANGUAGES CXX)

option(NEXORIA_BUILD_CLIENT "Build the optional 3D client target" OFF)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(nexoria_engine STATIC
  src/engine.cpp
)
target_include_directories(nexoria_engine PUBLIC include)
target_compile_features(nexoria_engine PUBLIC cxx_std_20)
if(MSVC)
  target_compile_options(nexoria_engine PRIVATE /W4 /permissive-)
else()
  target_compile_options(nexoria_engine PRIVATE -Wall -Wextra -Wpedantic)
endif()

add_executable(nexoria_server apps/server/main.cpp)
target_link_libraries(nexoria_server PRIVATE nexoria_engine)

add_executable(nexoria_world_compiler tools/world_compiler/main.cpp)
target_link_libraries(nexoria_world_compiler PRIVATE nexoria_engine)

if(NEXORIA_BUILD_CLIENT)
  add_library(nexoria_client_scene STATIC
    src/client_scene.cpp
  )
  target_include_directories(nexoria_client_scene PUBLIC include)
  target_link_libraries(nexoria_client_scene PUBLIC nexoria_engine)
  add_executable(nexoria_client apps/client/main.cpp)
  target_link_libraries(nexoria_client PRIVATE nexoria_client_scene)
  add_test(NAME client_smoke COMMAND nexoria_client)
endif()

enable_testing()
add_test(NAME server_smoke COMMAND nexoria_server --ticks 3)
