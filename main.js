
// ==UserScript==
// @name         GeoFS Carrier Ops
// @namespace    https://www.geo-fs.com/
// @version      1.3.2
// @description  Carrier deck crew, articulated shooter and kneeling launch signal
// @match        https://www.geo-fs.com/*
// @grant        none
// ==/UserScript==

(() => {
    "use strict";

    // CLEANUP
    if (window.carrierOpsRAF) cancelAnimationFrame(window.carrierOpsRAF);

    if (window.carrierOpsPrimitives && window.carrierOpsViewer) {
        window.carrierOpsPrimitives.forEach(p => {
            try { window.carrierOpsViewer.scene.primitives.remove(p); } catch (e) {}
        });
    }

    if (window.carrierOpsPanel) window.carrierOpsPanel.remove();

    const wait = setInterval(() => {
        if (typeof Cesium !== "undefined" &&
            window.geofs?.api?.viewer &&
            window.geofs?.aircraft?.instance) {
            clearInterval(wait);
            initialize();
        }
    }, 500);

    function initialize() {
        const C = Cesium;
        const viewer = geofs.api.viewer;
        const scene = viewer.scene;

        window.carrierOpsViewer = viewer;
        window.carrierOpsPrimitives = [];
        const objects = window.carrierOpsPrimitives;

        // SETTINGS
        const SCALE = 0.80;
        const DECK_OFFSET = -2.5;
        const FORWARD_OFFSET = 8;
        const RIGHT_OFFSET = 5;
        const TRANSITION_TIME = 850;

        let baseMatrix = null;
        let bodyRoot = null;
        let currentPose = "attention";
        let animationStart = null;
        let animationFrom = null;
        let animationTo = null;

        // COLORS
        const COLORS = {
            skin: "#C58F6B",
            navy: "#263B50",
            navyDark: "#172638",
            yellow: "#E5B52D",
            yellowDark: "#A77B18",
            green: "#3D7651",
            brown: "#76543B",
            khaki: "#A99A75",
            white: "#D9DDE0",
            gray: "#737B82",
            black: "#17191B",
            orange: "#E87525",
            coneWhite: "#E8E5D9",
            vehicleWhite: "#D5D5D0",
            vehicleYellow: "#D5A928",
            vehicleRed: "#A83B32"
        };

        function color(name) {
            return C.Color.fromCssColorString(COLORS[name] || name);
        }

        // MATRIX HELPERS
        function T(x, y, z) {
            return C.Matrix4.fromTranslation(
                new C.Cartesian3(x * SCALE, y * SCALE, z * SCALE),
                new C.Matrix4()
            );
        }

        function RX(a) {
            return C.Matrix4.fromRotationTranslation(
                C.Matrix3.fromRotationX(a),
                C.Cartesian3.ZERO,
                new C.Matrix4()
            );
        }

        function RY(a) {
            return C.Matrix4.fromRotationTranslation(
                C.Matrix3.fromRotationY(a),
                C.Cartesian3.ZERO,
                new C.Matrix4()
            );
        }

        function multiply(a, b) {
            return C.Matrix4.multiply(a, b, new C.Matrix4());
        }

        function worldMatrix(position, root = baseMatrix) {
            return multiply(
                root,
                T(position[0], position[1], position[2])
            );
        }

        // GEOMETRY
        function addGeometry(geometry, material, matrix) {
            const instance = new C.GeometryInstance({
                geometry,
                attributes: {
                    color: C.ColorGeometryInstanceAttribute.fromColor(
                        color(material)
                    )
                }
            });

            const primitive = scene.primitives.add(new C.Primitive({
                geometryInstances: instance,
                appearance: new C.PerInstanceColorAppearance({
                    flat: true,
                    translucent: false,
                    closed: true
                }),
                asynchronous: false,
                releaseGeometryInstances: false,
                modelMatrix: matrix
            }));

            objects.push(primitive);
            return primitive;
        }

        function box(position, dimensions, material, root = baseMatrix) {
            const geometry = C.BoxGeometry.fromDimensions({
                dimensions: new C.Cartesian3(
                    dimensions[0] * SCALE,
                    dimensions[1] * SCALE,
                    dimensions[2] * SCALE
                ),
                vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT
            });

            return addGeometry(
                geometry,
                material,
                worldMatrix(position, root)
            );
        }

        function sphere(position, radii, material, root = baseMatrix) {
            const geometry = new C.EllipsoidGeometry({
                radii: new C.Cartesian3(
                    radii[0] * SCALE,
                    radii[1] * SCALE,
                    radii[2] * SCALE
                ),
                vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT
            });

            return addGeometry(
                geometry,
                material,
                worldMatrix(position, root)
            );
        }

        function cylinder(position, length, top, bottom, material, root = baseMatrix) {
            const geometry = new C.CylinderGeometry({
                length: length * SCALE,
                topRadius: top * SCALE,
                bottomRadius: bottom * SCALE,
                slices: 14,
                vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT
            });

            return addGeometry(
                geometry,
                material,
                worldMatrix(position, root)
            );
        }

        // AIRCRAFT POSITION
        function updateBaseMatrix() {
            const aircraft = geofs.aircraft.instance;
            if (!aircraft?.llaLocation || !aircraft?.htr) return false;

            const heading = C.Math.toRadians(aircraft.htr[0]);
            const [lat, lon, alt] = aircraft.llaLocation;

            const aircraftPosition = C.Cartesian3.fromDegrees(
                lon, lat, alt + DECK_OFFSET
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

            baseMatrix = C.Transforms.headingPitchRollToFixedFrame(
                shooterPosition,
                new C.HeadingPitchRoll(heading - Math.PI / 2, 0, 0),
                C.Ellipsoid.WGS84,
                C.Transforms.eastNorthUpToFixedFrame
            );

            return true;
        }

        // SHOOTER BODY
        const bodyParts = [];
        const shooter = {
            left: null,
            right: null,
            leftLeg: null,
            rightLeg: null
        };

        // IMPORTANT: ALL body pieces are registered here.
        // This includes the head, neck and helmet.
        // They therefore follow bodyRoot during the kneel.
        function bodyBox(position, dimensions, material) {
            const primitive = box(position, dimensions, material, bodyRoot);
            bodyParts.push({ primitive, position });
            return primitive;
        }

        function bodySphere(position, radii, material) {
            const primitive = sphere(position, radii, material, bodyRoot);
            bodyParts.push({ primitive, position });
            return primitive;
        }

        function bodyCylinder(position, length, top, bottom, material) {
            const primitive = cylinder(
                position, length, top, bottom, material, bodyRoot
            );
            bodyParts.push({ primitive, position });
            return primitive;
        }

        function createShooterBody() {
            bodyRoot = baseMatrix;

            // Boots
            bodyBox([-0.13, 0, 0.08], [0.23, 0.34, 0.16], "black");
            bodyBox([0.13, 0, 0.08], [0.23, 0.34, 0.16], "black");

            // Legs
            shooter.leftLeg = bodyBox(
                [-0.13, 0, 0.40], [0.22, 0.24, 0.57], "navy"
            );

            shooter.rightLeg = bodyBox(
                [0.13, 0, 0.40], [0.22, 0.24, 0.57], "navy"
            );

            // Belt and torso
            bodyBox([0, 0, 0.76], [0.52, 0.31, 0.13], "navyDark");
            bodyBox([0, 0, 1.08], [0.58, 0.34, 0.55], "yellow");
            bodyBox([0, -0.176, 1.08], [0.10, 0.025, 0.43], "yellowDark");

            // Neck, head and helmet -- now attached to animated bodyRoot
            bodyCylinder([0, 0, 1.40], 0.12, 0.085, 0.085, "skin");
            bodySphere([0, 0, 1.55], [0.155, 0.15, 0.18], "skin");
            bodySphere([0, 0, 1.68], [0.18, 0.17, 0.09], "yellow");
            bodyBox([0, -0.105, 1.64], [0.30, 0.12, 0.035], "yellowDark");
        }

        // ARM SEGMENTS
        function makeArmSegment(length, width, depth, material) {
            const geometry = C.BoxGeometry.fromDimensions({
                dimensions: new C.Cartesian3(
                    width * SCALE,
                    depth * SCALE,
                    length * SCALE
                ),
                vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT
            });

            const instance = new C.GeometryInstance({
                geometry,
                attributes: {
                    color: C.ColorGeometryInstanceAttribute.fromColor(
                        color(material)
                    )
                }
            });

            const primitive = scene.primitives.add(new C.Primitive({
                geometryInstances: instance,
                appearance: new C.PerInstanceColorAppearance({
                    flat: true,
                    translucent: false,
                    closed: true
                }),
                asynchronous: false,
                releaseGeometryInstances: false,
                modelMatrix: baseMatrix
            }));

            objects.push(primitive);
            return primitive;
        }

        function makeArm(side) {
            const sign = side === "left" ? -1 : 1;

            return {
                side,
                shoulder: [sign * 0.35, 0, 1.23],
                upperLength: 0.40,
                lowerLength: 0.37,
                upper: makeArmSegment(0.40, 0.17, 0.18, "yellow"),
                lower: makeArmSegment(0.37, 0.15, 0.16, "yellow"),
                hand: sphere(
                    [sign * 0.35, 0, 0.85],
                    [0.09, 0.085, 0.09],
                    "skin"
                )
            };
        }

        // STRAIGHT ARM: both segments use the exact same rotation.
        function placeStraightArm(arm, angle) {
            const shoulder = multiply(
                bodyRoot,
                T(
                    arm.shoulder[0],
                    arm.shoulder[1],
                    arm.shoulder[2]
                )
            );

            const direction = RY(angle);

            arm.upper.modelMatrix = multiply(
                shoulder,
                multiply(
                    direction,
                    T(0, 0, -arm.upperLength / 2)
                )
            );

            arm.lower.modelMatrix = multiply(
                shoulder,
                multiply(
                    direction,
                    T(
                        0,
                        0,
                        -(arm.upperLength + arm.lowerLength / 2)
                    )
                )
            );

            arm.hand.modelMatrix = multiply(
                shoulder,
                multiply(
                    direction,
                    T(
                        0,
                        0,
                        -(arm.upperLength + arm.lowerLength)
                    )
                )
            );
        }

        // BENT ARM: used for the rear arm behind his back.
        function placeBentArm(arm, upperAngle, elbowBend, behind) {
            const shoulder = multiply(
                bodyRoot,
                T(
                    arm.shoulder[0],
                    arm.shoulder[1] + (behind ? 0.10 : 0),
                    arm.shoulder[2]
                )
            );

            const upperRotation = RY(upperAngle);

            arm.upper.modelMatrix = multiply(
                shoulder,
                multiply(
                    upperRotation,
                    T(0, 0, -arm.upperLength / 2)
                )
            );

            const elbow = multiply(
                shoulder,
                multiply(
                    upperRotation,
                    T(0, 0, -arm.upperLength)
                )
            );

            const lowerRotation = RY(upperAngle + elbowBend);

            arm.lower.modelMatrix = multiply(
                elbow,
                multiply(
                    lowerRotation,
                    T(0, 0, -arm.lowerLength / 2)
                )
            );

            arm.hand.modelMatrix = multiply(
                elbow,
                multiply(
                    lowerRotation,
                    T(0, 0, -arm.lowerLength)
                )
            );
        }

        function updateArm(arm, pose) {
            if (pose.straight) {
                placeStraightArm(arm, pose.angle);
            } else {
                placeBentArm(
                    arm, pose.angle, pose.bend, pose.behind
                );
            }
        }

        // KNEELING BODY ANIMATION
        function applyKneel(amount) {
            const drop = -0.42 * amount;
            const lean = 0.08 * amount;

            bodyRoot = multiply(
                baseMatrix,
                multiply(T(0, 0, drop), RX(lean))
            );

            // Every registered body piece follows the same root.
            // Head, neck, helmet, torso and belt all move together.
            bodyParts.forEach(part => {
                part.primitive.modelMatrix = worldMatrix(
                    part.position,
                    bodyRoot
                );
            });

            // Fold the left leg down into the kneeling pose.
            const kneeRoot = multiply(
                baseMatrix,
                T(-0.13, 0.02, 0.25)
            );

            shooter.leftLeg.modelMatrix = multiply(
                kneeRoot,
                multiply(
                    RY(-0.95 * amount),
                    T(0, 0, -0.12)
                )
            );

            // Supporting leg stays planted.
            shooter.rightLeg.modelMatrix = worldMatrix(
                [0.13, 0, 0.40],
                baseMatrix
            );
        }

        // SIGNAL POSES
        const POSES = {
            attention: {
                left: {
                    angle: 0, bend: 0.08,
                    behind: false, straight: false
                },
                right: {
                    angle: 0, bend: 0.08,
                    behind: false, straight: false
                },
                kneel: 0
            },

            extended: {
                left: {
                    angle: Math.PI / 2, bend: 0,
                    behind: false, straight: true
                },
                right: {
                    angle: -Math.PI / 2, bend: 0,
                    behind: false, straight: true
                },
                kneel: 0
            },

            launch: {
                left: {
                    angle: 0.15, bend: -1.75,
                    behind: true, straight: false
                },
                right: {
                    angle: -Math.PI / 2, bend: 0,
                    behind: false, straight: true
                },
                kneel: 1
            }
        };

        function copyPose(pose) {
            return JSON.parse(JSON.stringify(pose));
        }

        function smoothstep(t) {
            return t * t * (3 - 2 * t);
        }

        function blendPose(from, to, t) {
            const e = smoothstep(t);

            return {
                left: {
                    angle: from.left.angle +
                        (to.left.angle - from.left.angle) * e,
                    bend: from.left.bend +
                        (to.left.bend - from.left.bend) * e,
                    behind: to.left.behind,
                    straight: to.left.straight
                },
                right: {
                    angle: from.right.angle +
                        (to.right.angle - from.right.angle) * e,
                    bend: from.right.bend +
                        (to.right.bend - from.right.bend) * e,
                    behind: to.right.behind,
                    straight: to.right.straight
                },
                kneel: from.kneel +
                    (to.kneel - from.kneel) * e
            };
        }

        function applyPose(pose) {
            applyKneel(pose.kneel);
            updateArm(shooter.left, pose.left);
            updateArm(shooter.right, pose.right);
        }

        function animateToPose(name) {
            const target = POSES[name];
            if (!target) return;

            if (animationStart && animationFrom && animationTo) {
                const t = Math.min(
                    1,
                    (performance.now() - animationStart) / TRANSITION_TIME
                );

                animationFrom = blendPose(animationFrom, animationTo, t);
            } else {
                animationFrom = copyPose(POSES[currentPose]);
            }

            animationTo = copyPose(target);
            animationStart = performance.now();
            currentPose = name;
        }

        function updateAnimation(now) {
            if (!animationStart) {
                applyPose(POSES[currentPose]);
                return;
            }

            const t = Math.min(
                1,
                (now - animationStart) / TRANSITION_TIME
            );

            applyPose(blendPose(animationFrom, animationTo, t));

            if (t >= 1) {
                animationStart = null;
                animationFrom = null;
                animationTo = null;
                applyPose(POSES[currentPose]);
            }
        }

        // GROUND CREW
        function createCrew(x, y, uniform, pants, helmet) {
            const p = (dx, dy, dz) => [x + dx, y + dy, dz];

            box(p(-0.12, 0, 0.08), [0.20, 0.30, 0.15], "black");
            box(p(0.12, 0, 0.08), [0.20, 0.30, 0.15], "black");

            box(p(-0.12, 0, 0.39), [0.20, 0.23, 0.53], pants);
            box(p(0.12, 0, 0.39), [0.20, 0.23, 0.53], pants);

            box(p(0, 0, 0.88), [0.48, 0.29, 0.58], uniform);

            cylinder(p(0, 0, 1.24), 0.10, 0.075, 0.075, "skin");
            sphere(p(0, 0, 1.39), [0.14, 0.14, 0.17], "skin");

            sphere(p(0, 0, 1.50), [0.16, 0.16, 0.075], helmet);
            box(p(0, -0.10, 1.46), [0.27, 0.10, 0.03], helmet);

            box(p(-0.31, 0, 0.98), [0.15, 0.17, 0.43], uniform);
            box(p(0.31, 0, 0.98), [0.15, 0.17, 0.43], uniform);

            sphere(p(-0.31, 0, 0.72), [0.075, 0.07, 0.08], "skin");
            sphere(p(0.31, 0, 0.72), [0.075, 0.07, 0.08], "skin");
        }

        // VEHICLES BESIDE THE ISLAND BUILDING
        function createVehicle(x, y, bodyColor, cabColor) {
            box([x, y, 0.35], [2.2, 4.0, 0.55], bodyColor);
            box([x, y + 0.35, 0.92], [1.9, 1.8, 0.85], cabColor);
            box([x, y - 0.58, 0.98], [1.55, 0.04, 0.48], "gray");

            for (const side of [-1, 1]) {
                for (const end of [-1, 1]) {
                    cylinder(
                        [x + side * 1.08, y + end * 1.25, 0.28],
                        0.22, 0.32, 0.32, "black"
                    );
                }
            }

            box([x, y + 0.30, 1.42], [0.65, 0.15, 0.10], "yellow");
        }

        // CONES
        function createCone(x, y) {
            box([x, y, 0.045], [0.45, 0.45, 0.09], "orange");
            cylinder([x, y, 0.30], 0.48, 0.035, 0.18, "orange");
            cylinder([x, y, 0.22], 0.045, 0.135, 0.135, "coneWhite");
        }

        // BUILD SCENE
        function buildScene() {
            if (!updateBaseMatrix()) return false;

            bodyRoot = baseMatrix;

            createShooterBody();
            shooter.left = makeArm("left");
            shooter.right = makeArm("right");

            // Ground crew
            createCrew(-5, -5, "yellow", "navy", "yellow");
            createCrew(-8, -10, "green", "khaki", "white");
            createCrew(-5, -15, "navy", "navy", "yellow");
            createCrew(7, -8, "yellow", "navy", "yellow");
            createCrew(9, -14, "green", "khaki", "white");
            createCrew(-10, 5, "brown", "khaki", "white");

            // Vehicles beside island
            createVehicle(4, -38, "vehicleYellow", "white");
            createVehicle(10, -43, "vehicleWhite", "gray");
            createVehicle(-1, -40, "vehicleRed", "white");

            // Cones
            createCone(-4, -21);
            createCone(4, -21);
            createCone(-4, -27);
            createCone(4, -27);

            applyPose(POSES.attention);
            return true;
        }

        // UI
        const panel = document.createElement("div");

        Object.assign(panel.style, {
            position: "fixed",
            top: "120px",
            left: "25px",
            width: "245px",
            background: "rgba(17,23,30,0.94)",
            color: "#fff",
            border: "1px solid rgba(255,255,255,0.22)",
            borderRadius: "9px",
            zIndex: "999999",
            fontFamily: "Arial,sans-serif",
            fontSize: "13px",
            boxShadow: "0 5px 18px rgba(0,0,0,0.4)",
            overflow: "hidden"
        });

        const titleBar = document.createElement("div");

        Object.assign(titleBar.style, {
            padding: "11px",
            background: "#263746",
            fontWeight: "bold",
            cursor: "grab",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            userSelect: "none"
        });

        const title = document.createElement("span");
        title.textContent = "CARRIER OPERATIONS";

        const minimize = document.createElement("button");
        minimize.textContent = "−";

        Object.assign(minimize.style, {
            background: "transparent",
            color: "white",
            border: "none",
            fontSize: "20px",
            cursor: "pointer"
        });

        titleBar.append(title, minimize);
        panel.appendChild(titleBar);

        const content = document.createElement("div");
        content.style.padding = "11px";

        function makeButton(label, callback) {
            const button = document.createElement("button");
            button.textContent = label;

            Object.assign(button.style, {
                width: "100%",
                padding: "10px",
                marginBottom: "7px",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: "5px",
                background: "#34495b",
                color: "#fff",
                fontWeight: "bold",
                cursor: "pointer"
            });

            button.addEventListener("click", callback);
            button.addEventListener("mouseenter", () => {
                button.style.background = "#49657b";
            });
            button.addEventListener("mouseleave", () => {
                button.style.background = "#34495b";
            });

            content.appendChild(button);
        }

        makeButton("ATTENTION / IDLE", () => animateToPose("attention"));
        makeButton("ARMS EXTENDED", () => animateToPose("extended"));
        makeButton("LAUNCH SIGNAL", () => animateToPose("launch"));

        const divider = document.createElement("div");
        Object.assign(divider.style, {
            height: "1px",
            background: "rgba(255,255,255,0.18)",
            margin: "8px 0"
        });
        content.appendChild(divider);

        let sceneVisible = true;

        makeButton("HIDE / SHOW SCENE", () => {
            sceneVisible = !sceneVisible;
            objects.forEach(p => p.show = sceneVisible);
        });

        const status = document.createElement("div");
        status.textContent = "SYSTEM: READY";

        Object.assign(status.style, {
            marginTop: "5px",
            color: "#9fc7a6",
            fontSize: "11px",
            textAlign: "center"
        });

        content.appendChild(status);
        panel.appendChild(content);
        document.body.appendChild(panel);

        window.carrierOpsPanel = panel;

        let minimized = false;

        minimize.addEventListener("click", event => {
            event.stopPropagation();
            minimized = !minimized;
            content.style.display = minimized ? "none" : "block";
            minimize.textContent = minimized ? "+" : "−";
        });

        // DRAGGABLE PANEL
        let dragging = false;
        let dragX = 0;
        let dragY = 0;

        titleBar.addEventListener("pointerdown", event => {
            if (event.target === minimize) return;

            dragging = true;
            const rect = panel.getBoundingClientRect();

            dragX = event.clientX - rect.left;
            dragY = event.clientY - rect.top;

            titleBar.setPointerCapture(event.pointerId);
            titleBar.style.cursor = "grabbing";
        });

        titleBar.addEventListener("pointermove", event => {
            if (!dragging) return;
            panel.style.left = `${event.clientX - dragX}px`;
            panel.style.top = `${event.clientY - dragY}px`;
        });

        titleBar.addEventListener("pointerup", () => {
            dragging = false;
            titleBar.style.cursor = "grab";
        });

        titleBar.addEventListener("pointercancel", () => {
            dragging = false;
            titleBar.style.cursor = "grab";
        });

        // MAIN LOOP
        let built = false;

        function loop(now) {
            window.carrierOpsRAF = requestAnimationFrame(loop);

            if (!built) {
                if (buildScene()) {
                    built = true;
                    status.textContent = "SYSTEM: CREW ACTIVE";
                }
                return;
            }

            updateAnimation(now);
            scene.requestRender();
        }

        window.carrierOpsRAF = requestAnimationFrame(loop);

        console.log("[Carrier Ops] v1.3.2 loaded - full head and body kneeling animation enabled.");
    }
})();
