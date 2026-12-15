"""Shared Cycles settings for the garden cameras and transparent layers."""
import bpy


def configure(scene):
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    scene.cycles.device = 'CPU'
    for backend in ('OPTIX', 'CUDA', 'METAL', 'HIP'):
        try:
            prefs.compute_device_type = backend
            prefs.refresh_devices()
        except TypeError:
            continue
        if any(device.type == backend for device in prefs.devices):
            for device in prefs.devices:
                device.use = device.type == backend
            scene.cycles.device = 'GPU'
            print('Cycles:', backend, [d.name for d in prefs.devices if d.use], flush=True)
            break
    c = scene.cycles
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.denoising_quality = 'HIGH'
    c.denoising_prefilter = 'ACCURATE'
    c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.denoising_use_gpu = False  # Leave GPU memory for the scans and hair.
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.0035
    c.adaptive_min_samples = 32
    c.samples = 256
    c.seed = 15
    for layer in scene.view_layers:
        layer.cycles.use_denoising = True
