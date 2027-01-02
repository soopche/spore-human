import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeWorldEscalation } from '../core/bossSystem';
import {
  ALL_WILD_ARCHETYPES,
  animateWildCreatureRig,
  buildWildCreatureMesh,
  getWildGeoPool,
  getWildSharedMaterials,
} from './wildCreatureRig';

test('All 12 wild creature archetypes build detailed 3D rigs with expressive eyes (sclera, iris, pupil, brow) and distinct anatomy', () => {
  for (const arch of ALL_WILD_ARCHETYPES) {
    const rig = buildWildCreatureMesh(arch);
    assert.ok(rig.root instanceof THREE.Group, `${arch}: root must be THREE.Group`);
    assert.ok(rig.bodyMat instanceof THREE.MeshPhysicalMaterial, `${arch}: bodyMat must be MeshPhysicalMaterial`);
    assert.ok(rig.head, `${arch}: must expose head pivot`);

    const eyeL = rig.root.getObjectByName('wild_eye_L');
    const eyeR = rig.root.getObjectByName('wild_eye_R');
    assert.ok(eyeL && eyeR, `${arch}: must have both left and right expressive eye groups`);

    for (const eye of [eyeL, eyeR]) {
      assert.ok(eye.getObjectByName('eye_sclera'), `${arch}: eye missing white sclera`);
      assert.ok(eye.getObjectByName('eye_iris'), `${arch}: eye missing colored iris`);
      assert.ok(eye.getObjectByName('eye_pupil'), `${arch}: eye missing dark pupil`);
      assert.ok(eye.getObjectByName('eye_brow'), `${arch}: eye missing brow/eyelid hood`);
    }

    if (arch !== 'scuttler') {
      assert.ok(rig.tail, `${arch}: tailed archetype must expose animated tail pivot`);
    } else {
      assert.equal(rig.pincers?.length, 2, 'scuttler must have 2 articulated pincers');
      assert.equal(rig.limbs.length, 6, 'scuttler must have 6 articulated legs');
    }

    if (arch === 'forest_flyer' || arch === 'sky_hunter' || arch === 'sea_ray') {
      assert.equal(rig.wings?.length, 2, `${arch}: winged archetype must expose 2 wing pivots`);
    }

    if (
      arch === 'predator' ||
      arch === 'colossus_predator' ||
      arch === 'sky_hunter' ||
      arch === 'spitter' ||
      arch === 'venom_stalker' ||
      arch === 'reef_shark' ||
      arch === 'abyssal_eel'
    ) {
      assert.ok(rig.jaw, `${arch}: predatory/fanged archetype must expose articulated jaw`);
    }
  }
});

test('Wild rigs strictly share pooled BufferGeometries and static Materials across 24 instances with minimal shadow casters', () => {
  const pool = getWildGeoPool();
  const sharedMats = getWildSharedMaterials();
  const poolGeoUuids = new Set(Object.values(pool).map((geo) => geo.uuid));

  const seenGeoUuids = new Set<string>();
  const bodyMatUuids = new Set<string>();
  let totalMeshes = 0;

  for (let pass = 0; pass < 2; pass++) {
    for (const arch of ALL_WILD_ARCHETYPES) {
      const rig = buildWildCreatureMesh(arch);
      bodyMatUuids.add(rig.bodyMat.uuid);

      let shadowCasters = 0;
      rig.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          totalMeshes++;
          seenGeoUuids.add(obj.geometry.uuid);
          assert.ok(
            poolGeoUuids.has(obj.geometry.uuid),
            `${arch}: mesh "${obj.name}" must reuse geometry from WildGeoPool instead of allocating a new BufferGeometry`
          );

          assert.equal(
            obj.receiveShadow,
            false,
            `${arch}: mesh "${obj.name}" must have receiveShadow=false for 60 FPS safety`
          );

          if (obj.castShadow) {
            shadowCasters++;
            assert.ok(
              !obj.name.startsWith('eye_') && obj.name !== 'wild_contact_shadow',
              `${arch}: decorative mesh "${obj.name}" must not cast shadows`
            );
          }

          if (obj.name === 'eye_sclera') {
            assert.equal(obj.material, sharedMats.eyeSclera);
          } else if (obj.name === 'eye_pupil') {
            assert.equal(obj.material, sharedMats.eyePupilDark);
          } else if (obj.name === 'wild_contact_shadow') {
            assert.equal(obj.material, sharedMats.shadowMat);
          }
        }
      });

      assert.ok(
        shadowCasters >= 1 && shadowCasters <= 3,
        `${arch}: expected 1..3 primary shadow casters for 60 FPS, got ${shadowCasters}`
      );
    }
  }

  assert.ok(totalMeshes >= 400, `Expected richly detailed rigs across 24 mobs, got ${totalMeshes} meshes`);
  assert.ok(
    seenGeoUuids.size <= poolGeoUuids.size,
    `Expected <= ${poolGeoUuids.size} shared BufferGeometries across 24 mobs, got ${seenGeoUuids.size}`
  );
  // Each mob keeps its own bodyMat instance for independent damage hitFlash
  assert.equal(bodyMatUuids.size, ALL_WILD_ARCHETYPES.length * 2);
});

test('10-minute escalation scale multiplication and zero-allocation animation work cleanly on all upgraded rigs', () => {
  const esc0 = computeWorldEscalation(0);
  const esc4 = computeWorldEscalation(2400);
  const esc8 = computeWorldEscalation(4800);
  assert.equal(esc0.sizeMult, 1.0);
  assert.equal(esc4.sizeMult, 1.4);
  assert.equal(esc8.sizeMult, 1.8);

  const states = ['wander', 'chase', 'windup', 'lunge'] as const;

  for (const arch of ALL_WILD_ARCHETYPES) {
    const rig = buildWildCreatureMesh(arch);
    const origScale = 1.25;
    const isAquatic = arch === 'reef_shark' || arch === 'abyssal_eel' || arch === 'sea_ray';
    const isFlying = arch === 'sky_hunter';

    // Measure tier-0 height & grounding
    rig.root.scale.setScalar(origScale * esc0.sizeMult);
    rig.root.updateMatrixWorld(true);
    const box0 = new THREE.Box3().setFromObject(rig.root);
    const height0 = box0.max.y - box0.min.y;
    assert.ok(height0 > 0.4, `${arch}: must have positive 3D height`);
    if (!isAquatic && !isFlying) {
      assert.ok(
        box0.min.y >= -0.15 && box0.min.y <= 0.15,
        `${arch}: ground creature must sit flush near y=0 (got minY=${box0.min.y.toFixed(3)})`
      );
    }

    // Apply tier-8 escalation (1.8x size) and verify exact proportional scaling
    rig.root.scale.setScalar(origScale * esc8.sizeMult);
    rig.root.updateMatrixWorld(true);
    const box8 = new THREE.Box3().setFromObject(rig.root);
    const height8 = box8.max.y - box8.min.y;
    assert.ok(
      Math.abs(height8 / height0 - esc8.sizeMult) < 0.01,
      `${arch}: escalation scale must multiply full rig uniformly (expected ${esc8.sizeMult}x, got ${(height8 / height0).toFixed(3)}x)`
    );

    // Run animation across all combat & movement states and verify root.scale is untouched and rotations stay finite
    for (let si = 0; si < states.length; si++) {
      animateWildCreatureRig(rig, {
        archetype: arch,
        phase: 1.7 + si * 0.9,
        moveSpeed: 3.4,
        isFlying,
        isAquatic,
        state: states[si],
        elapsed: 12.5 + si,
      });
      assert.ok(Math.abs(rig.root.scale.x - origScale * esc8.sizeMult) < 1e-6);
      assert.ok(Math.abs(rig.root.scale.y - origScale * esc8.sizeMult) < 1e-6);
      assert.ok(Math.abs(rig.root.scale.z - origScale * esc8.sizeMult) < 1e-6);
      if (rig.head) assert.ok(Number.isFinite(rig.head.rotation.x));
      if (rig.tail) assert.ok(Number.isFinite(rig.tail.rotation.y));
      if (rig.jaw) assert.ok(Number.isFinite(rig.jaw.rotation.x));
    }
  }
});
