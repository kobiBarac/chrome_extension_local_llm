#!/usr/bin/env python3
"""
Generate LocalMind extension icons as PNG files.
Creates gradient icons with the LocalMind logo (+ symbol on circle).
Requires: Python 3 standard library only (uses struct + zlib for PNG).
"""
import math
import struct
import zlib
import os

def create_png(width, height, pixels):
    """Create a PNG file from RGBA pixel data."""
    def png_chunk(chunk_type, data):
        chunk_len = len(data)
        chunk_data = chunk_type + data
        return struct.pack('>I', chunk_len) + chunk_data + struct.pack('>I', zlib.crc32(chunk_data) & 0xffffffff)

    # PNG signature
    signature = b'\x89PNG\r\n\x1a\n'

    # IHDR chunk
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    ihdr = png_chunk(b'IHDR', ihdr_data)

    # IDAT chunk (raw pixel data with filter bytes)
    raw_data = b''
    for y in range(height):
        raw_data += b'\x00'  # Filter type: None
        for x in range(width):
            r, g, b, a = pixels[y][x]
            raw_data += bytes([r, g, b])  # RGB (no alpha for now)

    compressed = zlib.compress(raw_data, 9)
    idat = png_chunk(b'IDAT', compressed)

    # IEND chunk
    iend = png_chunk(b'IEND', b'')

    return signature + ihdr + idat + iend

def create_png_rgba(width, height, pixels):
    """Create a PNG file from RGBA pixel data with alpha channel."""
    def png_chunk(chunk_type, data):
        chunk_len = len(data)
        chunk_data = chunk_type + data
        return struct.pack('>I', chunk_len) + chunk_data + struct.pack('>I', zlib.crc32(chunk_data) & 0xffffffff)

    signature = b'\x89PNG\r\n\x1a\n'
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)  # color_type=6 = RGBA
    ihdr = png_chunk(b'IHDR', ihdr_data)

    raw_data = b''
    for y in range(height):
        raw_data += b'\x00'
        for x in range(width):
            r, g, b, a = pixels[y][x]
            raw_data += bytes([r, g, b, a])

    compressed = zlib.compress(raw_data, 9)
    idat = png_chunk(b'IDAT', compressed)
    iend = png_chunk(b'IEND', b'')

    return signature + ihdr + idat + iend


def lerp(a, b, t):
    return a + (b - a) * t


def generate_icon(size):
    """Generate a LocalMind icon of the given size."""
    pixels = []

    cx, cy = size / 2, size / 2
    radius = size / 2 - 1

    # Colors for the gradient: indigo (#6366f1) to violet (#8b5cf6)
    c1 = (99, 102, 241)   # #6366f1 (indigo)
    c2 = (139, 92, 246)   # #8b5cf6 (violet)

    for y in range(size):
        row = []
        for x in range(size):
            dx = x - cx
            dy = y - cy
            dist = math.sqrt(dx * dx + dy * dy)

            if dist <= radius:
                # Gradient: top-left = c1, bottom-right = c2
                t = (x / size + y / size) / 2
                r = int(lerp(c1[0], c2[0], t))
                g = int(lerp(c1[1], c2[1], t))
                b = int(lerp(c1[2], c2[2], t))

                # Anti-aliasing at edge
                if dist > radius - 1:
                    alpha = int((radius - dist) * 255)
                else:
                    alpha = 255

                # Draw plus symbol (white)
                bar_width = max(1, size // 10)
                bar_length = size * 0.45

                in_h_bar = abs(dy) <= bar_width / 2 and abs(dx) <= bar_length / 2
                in_v_bar = abs(dx) <= bar_width / 2 and abs(dy) <= bar_length / 2

                if in_h_bar or in_v_bar:
                    # White with slight transparency to blend
                    blend = 0.92
                    r = int(r * (1 - blend) + 255 * blend)
                    g = int(g * (1 - blend) + 255 * blend)
                    b = int(b * (1 - blend) + 255 * blend)

                row.append((
                    min(255, max(0, r)),
                    min(255, max(0, g)),
                    min(255, max(0, b)),
                    alpha
                ))
            else:
                # Outside circle — transparent
                row.append((0, 0, 0, 0))

        pixels.append(row)

    return create_png_rgba(size, size, pixels)


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    icons_dir = os.path.join(script_dir, 'icons')
    os.makedirs(icons_dir, exist_ok=True)

    sizes = [16, 32, 48, 128]

    for size in sizes:
        png_data = generate_icon(size)
        path = os.path.join(icons_dir, f'icon{size}.png')
        with open(path, 'wb') as f:
            f.write(png_data)
        print(f'Generated: icons/icon{size}.png ({len(png_data)} bytes)')

    print('All icons generated successfully!')


if __name__ == '__main__':
    main()
