# Synthetic video fixture

A 2-second silent 720×480 moving test pattern, created for this repository (not a real product or customer recording). Only used by isolated browser QA. Reproduce locally with:

```sh
ffmpeg -f lavfi -i testsrc2=size=720x480:rate=24 -t 2 -an -c:v libvpx -b:v 2M -y product-video.webm
```

No FFmpeg installation is required in the application or CI.
