# Every job builds its own image

The test and publish jobs each run `ci.py build` again instead of loading the build job's artifact. Three builds
of one commit are three images: nothing guarantees that the image published is the one that was tested (a base
image, a dependency or a timestamp can differ between builds). Build once; pass the image on.
