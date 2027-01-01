"""The first computation of the user must not wait for the compiler."""

import os
import subprocess
import sys

SCRIPT = """
import time
from engine.fem import warmup
from tests.support.structures import held_bracket, on_its_shelf
from engine.geometry import sampling, voxels
from engine.fem import kernels
import numpy as np

longest = start = 0
steps = warmup.steps()
while True:
    start = time.perf_counter()
    if next(steps, "end") == "end":
        break
    longest = max(longest, time.perf_counter() - start)
prepared = {loop.__name__: set(loop.signatures) for loop, _ in warmup.LOOPS}
response = held_bracket(3000, direct_below=300).solve([on_its_shelf()])
response.stress_at(np.array([[20, 20, 8.0]]), np.array([[0, 0, 1.0]]))
for module in (sampling, voxels, kernels):
    for name, loop in vars(module).items():
        for signature in getattr(loop, "signatures", ()):
            assert signature in prepared.get(name, ()), f"{name} was compiled again for {signature}"
print(f"longest step: {longest:.1f} s")
"""


def test_a_computation_compiles_nothing_more_once_the_engine_is_prepared():
    """In a process of its own: here, other tests have already used the loops in their own way."""
    done = subprocess.run([sys.executable, "-c", SCRIPT], capture_output=True, text=True, env=os.environ)
    assert done.returncode == 0, done.stderr
