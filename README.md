# GeoFS Carrier Ops

**Version:** 1.3.2  
**Platform:** GeoFS 4.0  
**Script Manager:** Tampermonkey  
**Rendering Engine:** CesiumJS

## Overview

GeoFS Carrier Ops is a carrier deck environment enhancement for GeoFS. It adds a 3D carrier deck crew, support vehicles, safety cones, and an animated aircraft carrier launch officer (shooter).

The main feature is an articulated shooter who can transition between different deck signaling positions, including a kneeling launch position. The mod uses Cesium geometry and transformations to create and animate the crew directly inside the GeoFS environment.

The goal is to make carrier operations feel more alive and realistic without interfering with normal aircraft controls.

## Features

### 1. Animated Deck Shooter
- Fully modeled 3D deck shooter.
- Separate upper and lower arm segments.
- Articulated arms with adjustable positions.
- Straight pointing arm during the launch signal.
- Rear arm bends down and behind the shooter's back.
- Animated kneeling position for launch operations.
- Head, helmet, neck, and torso move together during the kneeling animation.
- Smooth transitions between signaling positions.

### 2. Carrier Deck Crew
- Multiple additional deck crew members.
- Different uniform colors representing carrier deck personnel.
- Individual body parts built from 3D geometry.
- Crew members positioned around the carrier deck.

### 3. Support Vehicles
- Multiple static carrier support vehicles.
- Different vehicle body and cab colors.
- Wheels and basic vehicle details.
- Vehicles positioned toward the island/building side of the carrier to help keep the aircraft approach and launch areas clear.

### 4. Deck Safety Equipment
- Safety cones placed around designated deck areas.
- Simple 3D construction using Cesium geometry.

### 5. Interactive Control Panel
The mod includes a movable and minimizable control panel.

- Drag the title bar to reposition the panel.
- Use the minus button to minimize it.
- Use the plus button to reopen it.
- Hide or show the entire Carrier Ops scene.

## Controls

| Button | Function |
|---|---|
| ATTENTION / IDLE | Returns the shooter to his neutral standing position. |
| ARMS EXTENDED | Moves the shooter into an extended-arm signaling position. |
| LAUNCH SIGNAL | Moves the shooter into the kneeling launch position with the straight pointing arm and rear arm tucked behind his back. |
| HIDE / SHOW SCENE | Toggles visibility of the shooter, crew, vehicles, and deck equipment. |

All signaling positions use smooth transitions rather than instant movement.

## Installation

1. Install the Tampermonkey browser extension.
2. Open the Tampermonkey dashboard.
3. Create a new userscript.
4. Replace the default contents with the complete GeoFS Carrier Ops script.
5. Save the script.
6. Open or refresh GeoFS.
7. Allow the script to initialize once the GeoFS aircraft and Cesium viewer are available.

The control panel should appear once the scene has been created.

## Technical Information

### Rendering
The mod uses CesiumJS primitives to construct its 3D objects.

The main geometry types include:
- Boxes for torsos, limbs, vehicle bodies, and other solid objects.
- Ellipsoids for heads, hands, and rounded body parts.
- Cylinders for necks, wheels, and other cylindrical components.

Each object is created using a Cesium GeometryInstance and PerInstanceColorAppearance.

### Positioning
The shooter and deck environment are positioned relative to the active aircraft using its geographic location and heading.

Current positioning values:

| Setting | Value |
|---|---:|
| Model scale | 0.80 |
| Deck altitude offset | -2.5 |
| Forward offset | 8 |
| Right offset | 5 |
| Animation transition | 850 ms |

These values control the placement and scale of the shooter relative to the aircraft.

### Animation System
The shooter uses separate upper-arm and forearm geometry with independent model matrices.

The pointing arm uses the same rotation for both segments, keeping the arm straight throughout the launch signal.

The rear arm uses a separate elbow rotation to create the bent-back position.

The kneeling animation adjusts the body transformation and folds the supporting leg into position. The head, neck, helmet, and torso are registered as body parts so they follow the same animated transformation.

Smoothstep interpolation is used to make transitions appear more natural.

### Cleanup System
The script removes previously created Carrier Ops primitives and its control panel before initializing a new instance.

This helps prevent duplicate crew members, vehicles, and control panels when the script is reloaded.

## Requirements

- GeoFS running in a supported browser.
- CesiumJS available through GeoFS.
- Tampermonkey or a compatible userscript manager.
- An initialized GeoFS aircraft.

## Notes and Limitations

- The crew and support vehicles are static scene objects rather than independently controlled AI characters.
- The shooter has animated signaling positions but does not currently perform a complete autonomous launch sequence.
- The mod does not control aircraft throttle, catapult systems, flight controls, or other aircraft functions.
- Positioning values may need adjustment for different aircraft or carrier setups.
- The scene is built using the aircraft's position when initialization occurs.

## Project Goal

GeoFS Carrier Ops is designed to bring more life and detail to carrier operations in GeoFS. The long-term goal is to develop a more complete carrier environment with realistic deck personnel, signaling animations, support equipment, and interactive operational features.

**Current release: v1.3.2 — Animated Carrier Deck Crew and Kneeling Launch Shooter.**

<img width="1193" height="717" alt="Screenshot 2026-12-22 014237" src="https://github.com/user-attachments/assets/b4ddb88a-e4ea-419a-8908-37957410e555" />

<img width="1596" height="282" alt="Screenshot 2026-12-22 013711" src="https://github.com/user-attachments/assets/c0b697d8-2d2f-4423-bc20-d13b0e523ba0" />

<img width="837" height="482" alt="Screenshot 2026-12-22 013639" src="https://github.com/user-attachments/assets/136d4c60-57cc-41bd-89ce-da1e6d2ab3f5" />
