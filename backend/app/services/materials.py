"""Materials for printing. The values are indicative: those of the filament maker are better."""

from app.schemas.material import Material

PLA = Material(
    name="PLA",
    young_modulus_mpa=3000,
    poisson_ratio=0.35,
    tensile_strength_mpa=45,
    layer_strength_percent=55,
    density_g_cm3=1.24,
)
PETG = Material(
    name="PETG",
    young_modulus_mpa=1900,
    poisson_ratio=0.38,
    tensile_strength_mpa=40,
    layer_strength_percent=60,
    density_g_cm3=1.27,
)
