# Pull requests publish images

The publish job has no condition, so every pull request pushes an image and moves the staging tag to it: an
unreviewed change becomes what staging runs. Build and test pull requests; publish and promote only from main.
