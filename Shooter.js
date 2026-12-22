
// ==UserScript==
// @name         GeoFS Carrier Ops
// @namespace    https://www.geo-fs.com/
// @version      0.8.0
// @description  3D carrier deck shooter with articulated arms and crew signals
// @match        https://www.geo-fs.com/*
// @grant        none
// ==/UserScript==

(() => {
    "use strict";

    const C = Cesium;
    const viewer = geofs.api.viewer;
    const aircraft = geofs.aircraft.instance;

    if (!viewer || !aircraft?.llaLocation) {
        console.error("[Carrier Ops] GeoFS unavailable.");
        return;
    }

    // =========================================
    // CLEANUP
    // =========================================

    if (window.carrierShooterRAF) {
        cancelAnimationFrame(window.carrierShooterRAF);
        window.carrierShooterRAF = null;
    }

    if (window.carrierOpsPanel) {
        window.carrierOpsPanel.remove();
        window.carrierOpsPanel = null;
    }

    if (window.carrierOpsPrimitives) {
        window.carrierOpsPrimitives.forEach(p => {
            try {
                viewer.scene.primitives.remove(p);
            } catch (e) {}
        });
    }

    if (window.carrierShooter) {
        window.carrierShooter.forEach(e => {
            try {
                viewer.entities.remove(e);
            } catch (e) {}
        });
    }

    window.carrierOpsPrimitives = [];

    // =========================================
    // SETTINGS
    // =========================================

    const SCALE = 0.80;

    // CONFIRMED WORKING DECK POSITION
    const DECK_OFFSET = -2.5;
    const FORWARD_OFFSET = 8;
    const RIGHT_OFFSET = 5;

    const heading = C.Math.toRadians(aircraft.htr[0]);

    const COLORS = {
        yellow: "#D9A51F",
        yellowDark: "#A77D13",
        green: "#526B43",
        greenLight: "#71835A",
        darkGreen: "#384632",
        pants: "#55594A",
        pantsDark: "#3E4439",
        black: "#17191B",
        rubber: "#252525",
        skin: "#B98261",
        skinShadow: "#875B43",
        visor: "#202C32",
        silver: "#AAB1B5"
    };

    const MAT = {};

    for (const [key, value] of Object.entries(COLORS)) {
        MAT[key] = C.Color.fromCssColorString(value);

        if (!MAT[key]) {
            console.error("[Carrier Ops] Invalid color:", key);
            return;
        }
    }

    // =========================================
    // POSITIONING
    // =========================================

    const [lat, lon, alt] = aircraft.llaLocation;

    const aircraftPosition = C.Cartesian3.fromDegrees(
        lon,
        lat,
        alt + DECK_OFFSET
    );

    const enu = C.Transforms.eastNorthUpToFixedFrame(
        aircraftPosition
    );

    const east =
        Math.sin(heading) * FORWARD_OFFSET +
        Math.cos(heading) * RIGHT_OFFSET;

    const north =
        Math.cos(heading) * FORWARD_OFFSET -
        Math.sin(heading) * RIGHT_OFFSET;

    const shooterPosition = C.Matrix4.multiplyByPoint(
        enu,
        new C.Cartesian3(east, north, 0),
        new C.Cartesian3()
    );

    const baseMatrix =
        C.Transforms.headingPitchRollToFixedFrame(
            shooterPosition,
            new C.HeadingPitchRoll(
                heading - Math.PI / 2,
                0,
                0
            ),
            C.Ellipsoid.WGS84,
            C.Transforms.eastNorthUpToFixedFrame
        );

    // =========================================
    // GEOMETRY HELPERS
    // =========================================

    const vertexFormat =
        C.PerInstanceColorAppearance.VERTEX_FORMAT;

    function makePart(name, dimensions, center, color, rounded = false) {

        const geometry = rounded
            ? new C.EllipsoidGeometry({
                radii: new C.Cartesian3(
                    dimensions[0] * SCALE,
                    dimensions[1] * SCALE,
                    dimensions[2] * SCALE
                ),
                vertexFormat
            })
            : C.BoxGeometry.fromDimensions({
                dimensions: new C.Cartesian3(
                    dimensions[0] * SCALE,
                    dimensions[1] * SCALE,
                    dimensions[2] * SCALE
                ),
                vertexFormat
            });

        return new C.GeometryInstance({
            id: name,
            geometry,

            modelMatrix: C.Matrix4.fromTranslation(
                new C.Cartesian3(
                    center[0] * SCALE,
                    center[1] * SCALE,
                    center[2] * SCALE
                )
            ),

            attributes: {
                color: C.ColorGeometryInstanceAttribute.fromColor(
                    MAT[color]
                )
            }
        });
    }

    function box(name, d, p, color) {
        return makePart(name, d, p, color, false);
    }

    function oval(name, d, p, color) {
        return makePart(name, d, p, color, true);
    }

    function createPrimitive(parts) {

        const primitive = new C.Primitive({
            geometryInstances: parts,

            appearance: new C.PerInstanceColorAppearance({
                flat: true,
                closed: true,
                translucent: false
            }),

            modelMatrix: C.Matrix4.clone(baseMatrix),
            asynchronous: false,
            releaseGeometryInstances: false,
            allowPicking: false,
            show: true
        });

        viewer.scene.primitives.add(primitive);
        window.carrierOpsPrimitives.push(primitive);

        return primitive;
    }

    // =========================================
    // BODY
    // =========================================

    const bodyParts = [

        // Rear kneeling leg
        oval("Rear thigh", [0.32,0.14,0.15],
            [-0.23,-0.13,0.55], "pants"),

        oval("Rear shin", [0.31,0.12,0.11],
            [-0.48,-0.13,0.18], "pantsDark"),

        box("Rear boot", [0.38,0.23,0.16],
            [-0.68,-0.13,0.10], "rubber"),

        // Forward leg
        oval("Front thigh", [0.22,0.14,0.16],
            [0.10,0.14,0.68], "pants"),

        oval("Front shin", [0.12,0.11,0.27],
            [0.38,0.14,0.35], "pants"),

        box("Front boot", [0.42,0.24,0.16],
            [0.49,0.14,0.10], "rubber"),

        // Waist and belt
        oval("Waist", [0.19,0.22,0.14],
            [-0.03,0,0.92], "pants"),

        box("Belt", [0.39,0.46,0.08],
            [-0.03,0,1.02], "black"),

        // Torso
        oval("Yellow jersey", [0.21,0.31,0.34],
            [0.02,0,1.39], "yellow"),

        box("Jersey hem", [0.37,0.59,0.07],
            [-0.01,0,1.08], "yellowDark"),

        // Neck and head
        oval("Neck", [0.09,0.09,0.10],
            [0.04,0,1.79], "skin"),

        oval("Head", [0.16,0.15,0.19],
            [0.05,0,2.02], "skin"),

        oval("Chin", [0.12,0.13,0.07],
            [0.13,0,1.94], "skinShadow"),

        // Helmet
        oval("Cranial helmet", [0.20,0.19,0.12],
            [0.03,0,2.22], "green"),

        box("Helmet rim", [0.10,0.34,0.045],
            [0.20,0,2.17], "greenLight"),

        oval("Left ear cup", [0.07,0.055,0.09],
            [0.02,-0.19,2.10], "black"),

        oval("Right ear cup", [0.07,0.055,0.09],
            [0.02,0.19,2.10], "black"),

        // Goggles
        box("Goggle frame", [0.07,0.27,0.075],
            [0.19,0,2.05], "black"),

        box("Goggle lens", [0.025,0.22,0.045],
            [0.23,0,2.05], "visor"),

        // Harness
        box("Harness left", [0.055,0.07,0.43],
            [0.02,-0.19,1.40], "darkGreen"),

        box("Harness right", [0.055,0.07,0.43],
            [0.02,0.19,1.40], "darkGreen"),

        box("Harness waist", [0.08,0.46,0.07],
            [-0.02,0,1.19], "darkGreen"),

        box("Equipment pouch", [0.18,0.16,0.19],
            [-0.13,0.25,0.91], "black")
    ];

    const body = createPrimitive(bodyParts);

    // =========================================
    // ARTICULATED ARM SYSTEM
    // =========================================

    function createArm(name, side) {

        // Upper arm and shoulder
        const upperParts = [

            oval(name + " shoulder", [0.13,0.13,0.14],
                [0,0,0.04], "yellow"),

            oval(name + " upper arm", [0.11,0.11,0.20],
                [0,0,0.18], "yellow"),

            oval(name + " sleeve end", [0.105,0.105,0.045],
                [0,0,0.32], "yellowDark")
        ];

        // Forearm, elbow and glove
        const forearmParts = [

            oval(name + " elbow", [0.095,0.095,0.095],
                [0,0,0], "yellow"),

            oval(name + " forearm", [0.09,0.09,0.17],
                [0,0,0.15], "yellow"),

            oval(name + " wrist cuff", [0.095,0.095,0.045],
                [0,0,0.29], "darkGreen"),

            oval(name + " glove", [0.105,0.105,0.10],
                [0,0,0.36], "black")
        ];

        return {
            side,
            upper: createPrimitive(upperParts),
            forearm: createPrimitive(forearmParts)
        };
    }

    const leftArm = createArm("Left", -1);
    const rightArm = createArm("Right", 1);

    // =========================================
    // ARM TRANSFORMATIONS
    // =========================================

    function setArm(arm, angle, bend) {

        const shoulder = new C.Cartesian3(
            -0.01 * SCALE,
            arm.side * 0.34 * SCALE,
            1.62 * SCALE
        );

        const upperRotation = C.Quaternion.fromAxisAngle(
            C.Cartesian3.UNIT_Y,
            angle
        );

        const shoulderMatrix =
            C.Matrix4.fromTranslationQuaternionRotationScale(
                shoulder,
                upperRotation,
                new C.Cartesian3(1,1,1)
            );

        // Upper arm rotates from shoulder
        arm.upper.modelMatrix = C.Matrix4.multiply(
            baseMatrix,
            shoulderMatrix,
            new C.Matrix4()
        );

        // Forearm starts at the elbow
        const elbowTranslation = C.Matrix4.fromTranslation(
            new C.Cartesian3(0, 0, 0.34 * SCALE)
        );

        const elbowRotation = C.Matrix4.fromRotationTranslation(
            C.Matrix3.fromQuaternion(
                C.Quaternion.fromAxisAngle(
                    C.Cartesian3.UNIT_Y,
                    bend
                )
            )
        );

        const forearmLocal = C.Matrix4.multiply(
            shoulderMatrix,
            elbowTranslation,
            new C.Matrix4()
        );

        C.Matrix4.multiply(
            forearmLocal,
            elbowRotation,
            forearmLocal
        );

        arm.forearm.modelMatrix = C.Matrix4.multiply(
            baseMatrix,
            forearmLocal,
            new C.Matrix4()
        );
    }

    // =========================================
    // CREW POSITIONS
    // =========================================

    const MODES = {
        attention: 0,
        extended: 1,
        launch: 2
    };

    const POSES = {

        attention: {
            left:  { angle: Math.PI, bend: 0.10 },
            right: { angle: Math.PI, bend: 0.10 }
        },

        extended: {
            left:  { angle: Math.PI / 2, bend: 0.05 },
            right: { angle: Math.PI / 2, bend: 0.05 }
        },

        launch: {
            // Pointing toward the aircraft's forward direction
            right: { angle: Math.PI / 2, bend: 0.00 },

            // Other arm bent and held back
            left:  { angle: Math.PI * 0.85, bend: 0.65 }
        }
    };

    let mode = MODES.attention;

    let currentPose = {
        left:  { ...POSES.attention.left },
        right: { ...POSES.attention.right }
    };

    let transition = null;

    // =========================================
    // APPLY POSE
    // =========================================

    function applyPose(pose) {

        setArm(
            leftArm,
            pose.left.angle,
            pose.left.bend
        );

        setArm(
            rightArm,
            pose.right.angle,
            pose.right.bend
        );
    }

    // =========================================
    // SMOOTH SIGNAL TRANSITIONS
    // =========================================

    function transitionTo(name) {

        const target = POSES[name];

        if (!target) return;

        transition = {
            start: performance.now(),
            duration: 550,

            from: {
                left: { ...currentPose.left },
                right: { ...currentPose.right }
            },

            to: {
                left: { ...target.left },
                right: { ...target.right }
            }
        };

        mode = MODES[name];
    }

    function updateTransition(now) {

        if (!transition) return;

        const elapsed = now - transition.start;

        const t = Math.min(
            elapsed / transition.duration,
            1
        );

        // Smooth ease-in/ease-out
        const smooth = t * t * (3 - 2 * t);

        for (const side of ["left", "right"]) {

            currentPose[side].angle =
                transition.from[side].angle +
                (
                    transition.to[side].angle -
                    transition.from[side].angle
                ) * smooth;

            currentPose[side].bend =
                transition.from[side].bend +
                (
                    transition.to[side].bend -
                    transition.from[side].bend
                ) * smooth;
        }

        applyPose(currentPose);

        if (t >= 1) {
            currentPose = {
                left: { ...transition.to.left },
                right: { ...transition.to.right }
            };

            transition = null;
        }
    }

    // =========================================
    // CONTROL PANEL
    // =========================================

    const panel = document.createElement("div");

    panel.style.cssText = `
        position:fixed;
        top:115px;
        right:20px;
        width:245px;
        padding:15px;
        background:rgba(15,20,27,.96);
        color:white;
        border:1px solid #78838c;
        border-radius:8px;
        z-index:999999;
        font-family:Arial,sans-serif;
        box-shadow:0 5px 22px #0009;
    `;

    panel.innerHTML = `
        <div style="font-size:19px;font-weight:bold">
            CARRIER OPS
        </div>

        <div style="font-size:10px;color:#9daab5;margin:4px 0 15px">
            FLIGHT DECK PERSONNEL
        </div>

        <div id="carrierStatus"
             style="color:#e5b526;font-weight:bold;font-size:12px;margin-bottom:12px">
            POSITION: ATTENTION
        </div>

        <button data-mode="attention">
            ATTENTION / IDLE
        </button>

        <button data-mode="extended">
            ARMS EXTENDED
        </button>

        <button data-mode="launch">
            LAUNCH SIGNAL
        </button>

        <div style="font-size:10px;color:#84909a;margin-top:12px">
            GEOFS CARRIER OPS v0.8.0
        </div>
    `;

    panel.querySelectorAll("button").forEach(button => {

        button.style.cssText = `
            width:100%;
            padding:11px;
            margin:4px 0;
            background:#303c48;
            color:white;
            border:1px solid #687888;
            border-radius:5px;
            cursor:pointer;
            font-size:11px;
            font-weight:bold;
        `;

        button.addEventListener("click", () => {

            const name = button.dataset.mode;

            transitionTo(name);

            panel.querySelector("#carrierStatus").textContent =
                "POSITION: " + name.toUpperCase();

            viewer.scene.requestRender();
        });
    });

    document.body.appendChild(panel);
    window.carrierOpsPanel = panel;

    // =========================================
    // RENDER AND ANIMATION LOOP
    // =========================================

    function animate(now) {

        updateTransition(now);

        viewer.scene.requestRender();

        window.carrierShooterRAF =
            requestAnimationFrame(animate);
    }

    applyPose(currentPose);

    window.carrierShooterRAF =
        requestAnimationFrame(animate);

    // =========================================
    // DEBUG INFORMATION
    // =========================================

    console.log("[Carrier Ops] v0.8.0 loaded.");
    console.log("Shooter position:", shooterPosition);
    console.log("Deck offset:", DECK_OFFSET);
    console.log("Body:", body);
    console.log("Primitive count:", window.carrierOpsPrimitives.length);
    console.log("Articulated arms:", leftArm, rightArm);

})();
