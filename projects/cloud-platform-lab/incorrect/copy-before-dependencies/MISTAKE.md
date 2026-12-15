# Sources copied before the dependencies are resolved

`COPY . .` comes before the Maven step, so every source edit changes that layer and every later layer: dependency
resolution is no longer a separate step that can be reused, and each build after an edit starts it again.
