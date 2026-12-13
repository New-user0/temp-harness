#pragma once
#include "transport.h"
typedef struct orbit_frame_forwarding_client orbit_frame_forwarding_client;
typedef struct orbit_frame_forwarding_surface orbit_frame_forwarding_surface;
typedef struct orbit_frame_forwarding_event { int kind; char text[ORBIT_HARNESS_FRAME_FORWARDING_TEXT_CAPACITY]; } orbit_frame_forwarding_event;
orbit_frame_forwarding_client* orbit_frame_forwarding_connect(const char* tx, char* error, size_t error_size);
typedef struct orbit_frame_forwarding_connect_options {
  void* device;
  uint32_t timeout_ms;
  void* cancellation_context;
  int (*cancelled)(void*);
} orbit_frame_forwarding_connect_options;
orbit_frame_forwarding_client* orbit_frame_forwarding_connect_with_options(const char* tx,
  const orbit_frame_forwarding_connect_options* options, char* error, size_t error_size);
orbit_frame_forwarding_surface* orbit_frame_forwarding_acquire(orbit_frame_forwarding_client* client, uint32_t width, uint32_t height);
int orbit_frame_forwarding_write_bgra(orbit_frame_forwarding_surface* surface, const void* pixels, size_t stride);
int orbit_frame_forwarding_submit(orbit_frame_forwarding_client* client, orbit_frame_forwarding_surface* surface, uint64_t frame_id, const char* metadata_json);
int orbit_frame_forwarding_trim(orbit_frame_forwarding_client* client);
int orbit_frame_forwarding_poll(orbit_frame_forwarding_client* client, uint32_t timeout_ms, orbit_frame_forwarding_event* event);
int orbit_frame_forwarding_send(orbit_frame_forwarding_client* client, const char* json);
void orbit_frame_forwarding_close(orbit_frame_forwarding_client* client);
