
 // ==UserScript==
 // @name         GeoFS Carrier Ops - Flight Deck Life
 // @namespace    https://www.geo-fs.com/
 // @version      0.3.0
 // @description  Carrier flight deck crew and island-side support vehicles
 // @match        https://www.geo-fs.com/*
 // @grant        none
 // ==/UserScript==

 (() => {
    "use strict";

    const C = Cesium;
    const viewer = geofs.api.viewer;
    const aircraft = geofs.aircraft.instance;

    if (!viewer || !aircraft?.llaLocation || !aircraft?.htr) {
        console.error("[Flight Deck Life] GeoFS unavailable.");
        return;
    }

    // =========================================
    // CLEANUP - ONLY THIS SCRIPT
    // =========================================

    if (window.carrierLifeRAF) {
        cancelAnimationFrame(window.carrierLifeRAF);
        window.carrierLifeRAF = null;
    }

    if (window.carrierLifePanel) {
        window.carrierLifePanel.remove();
        window.carrierLifePanel = null;
    }

    if (window.carrierLifePrimitives) {
        window.carrierLifePrimitives.forEach(p => {
            try { viewer.scene.primitives.remove(p); } catch (e) {}
        });
    }

    window.carrierLifePrimitives = [];

    // =========================================
    // SETTINGS
    // =========================================

    const SCALE = 0.80;
    const DECK_OFFSET = -2.5;

    // Official v0.8.0 reference position
    const FORWARD_OFFSET = 8;
    const RIGHT_OFFSET = 5;

    const COLORS = {
        yellow: "#D9A51F",
        yellowDark: "#A77D13",
        green: "#526B43",
        greenLight: "#71835A",
        darkGreen: "#384632",
        red: "#A8322D",
        blue: "#365E83",
        white: "#D8D9D4",
        pants: "#55594A",
        pantsDark: "#3E4439",
        black: "#17191B",
        rubber: "#252525",
        skin: "#B98261",
        visor: "#202C32",
        silver: "#AAB1B5",
        vehicle: "#68716B",
        vehicleDark: "#3B423E",
        vehicleLight: "#90978F",
        rescue: "#B8322D",
        rescueLight: "#E5E0D3",
        glass: "#263B45"
    };

    const MAT = {};

    for (const [key, value] of Object.entries(COLORS)) {
        MAT[key] = C.Color.fromCssColorString(value);

        if (!MAT[key]) {
            console.error("[Flight Deck Life] Invalid color:", key);
            return;
        }
    }

    const vertexFormat =
        C.PerInstanceColorAppearance.VERTEX_FORMAT;

    // =========================================
    // CARRIER REFERENCE POSITION
    // =========================================

    const heading = C.Math.toRadians(aircraft.htr[0]);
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

    const referencePosition = C.Matrix4.multiplyByPoint(
        enu,
        new C.Cartesian3(east, north, 0),
        new C.Cartesian3()
    );

    const baseMatrix =
        C.Transforms.headingPitchRollToFixedFrame(
            referencePosition,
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

    const box = (n, d, p, c) => makePart(n, d, p, c);
    const oval = (n, d, p, c) => makePart(n, d, p, c, true);

    function addObject(name, parts, position, rotation = 0) {

        const translation = C.Matrix4.fromTranslation(
            new C.Cartesian3(
                position[0],
                position[1],
                position[2] || 0
            )
        );

        const quaternion = C.Quaternion.fromAxisAngle(
            C.Cartesian3.UNIT_Z,
            rotation
        );

        const rotationMatrix = C.Matrix4.fromRotationTranslation(
            C.Matrix3.fromQuaternion(quaternion)
        );

        const localMatrix = C.Matrix4.multiply(
            translation,
            rotationMatrix,
            new C.Matrix4()
        );

        const modelMatrix = C.Matrix4.multiply(
            baseMatrix,
            localMatrix,
            new C.Matrix4()
        );

        const primitive = new C.Primitive({
            geometryInstances: parts,

            appearance: new C.PerInstanceColorAppearance({
                flat: true,
                closed: true,
                translucent: false
            }),

            modelMatrix,
            asynchronous: false,
            releaseGeometryInstances: false,
            allowPicking: false,
            show: true
        });

        viewer.scene.primitives.add(primitive);
        window.carrierLifePrimitives.push(primitive);

        return primitive;
    }

    // =========================================
    // DECK CREW
    // =========================================

    const crew = [];

    function createCrew(name, shirt, helmet, position, pose = "ready") {

        const parts = [

            // Boots
            box(name + " boot L", [0.32,0.17,0.12],
                [0.10,-0.12,0.08], "rubber"),

            box(name + " boot R", [0.32,0.17,0.12],
                [0.10,0.12,0.08], "rubber"),

            // Legs
            oval(name + " leg L", [0.15,0.15,0.48],
                [0,-0.12,0.38], "pants"),

            oval(name + " leg R", [0.15,0.15,0.48],
                [0,0.12,0.38], "pantsDark"),

            // Belt and torso
            box(name + " belt", [0.22,0.36,0.07],
                [0,0,0.73], "black"),

            oval(name + " torso", [0.24,0.43,0.39],
                [0,0,1.02], shirt),

            // Neck and head
            oval(name + " neck", [0.085,0.085,0.09],
                [0,0,1.27], "skin"),

            oval(name + " head", [0.14,0.13,0.17],
                [0,0,1.43], "skin"),

            // Helmet
            oval(name + " helmet", [0.18,0.17,0.10],
                [-0.02,0,1.59], helmet),

            box(name + " helmet rim", [0.08,0.31,0.035],
                [0.10,0,1.54], "black"),

            // Goggles and patch
            box(name + " goggles", [0.035,0.19,0.055],
                [0.125,0,1.45], "visor"),

            box(name + " chest patch", [0.035,0.12,0.09],
                [0.17,0.10,1.09], "white")
        ];

        if (pose === "director") {

            // Both arms extended
            parts.push(
                oval(name + " shoulder L", [0.12,0.13,0.13],
                    [0,-0.23,1.15], shirt),

                oval(name + " shoulder R", [0.12,0.13,0.13],
                    [0,0.23,1.15], shirt),

                oval(name + " arm L", [0.11,0.28,0.11],
                    [0,-0.43,1.15], shirt),

                oval(name + " arm R", [0.11,0.28,0.11],
                    [0,0.43,1.15], shirt),

                oval(name + " hand L", [0.075,0.075,0.09],
                    [0,-0.61,1.15], "skin"),

                oval(name + " hand R", [0.075,0.075,0.09],
                    [0,0.61,1.15], "skin")
            );

        } else if (pose === "signal") {

            // One arm raised
            parts.push(
                oval(name + " arm L", [0.11,0.13,0.25],
                    [0,-0.29,0.99], shirt),

                oval(name + " hand L", [0.075,0.075,0.09],
                    [0,-0.29,0.80], "skin"),

                oval(name + " arm R", [0.11,0.13,0.25],
                    [0,0.29,1.22], shirt),

                oval(name + " hand R", [0.075,0.075,0.09],
                    [0,0.29,1.43], "skin")
            );

        } else {

            // Ready stance
            parts.push(
                oval(name + " arm L", [0.11,0.13,0.27],
                    [0,-0.29,0.99], shirt),

                oval(name + " arm R", [0.11,0.13,0.27],
                    [0,0.29,0.99], shirt),

                oval(name + " hand L", [0.075,0.075,0.09],
                    [0,-0.29,0.79], "skin"),

                oval(name + " hand R", [0.075,0.075,0.09],
                    [0,0.29,0.79], "skin")
            );
        }

        crew.push(addObject(name, parts, position));
    }

    // =========================================
    // CREW PLACEMENT
    //
    // Center launch path remains open.
    // Crew positioned around the outer edges.
    // =========================================

    // Directors
    createCrew("Director Alpha", "yellow", "green",
        [-12,-9,0], "director");

    createCrew("Director Bravo", "yellow", "green",
        [12,-9,0], "signal");

    // Plane captains
    createCrew("Plane Captain Alpha", "green", "greenLight",
        [-14,-3,0], "ready");

    createCrew("Plane Captain Bravo", "green", "greenLight",
        [14,-3,0], "ready");

    createCrew("Maintenance Crew", "green", "greenLight",
        [-14,8,0], "ready");

    // Safety crew
    createCrew("Safety Crew Alpha", "red", "white",
        [14,8,0], "ready");

    createCrew("Safety Crew Bravo", "red", "white",
        [12,15,0], "ready");

    // Support crew
    createCrew("Support Crew Alpha", "blue", "white",
        [-12,15,0], "ready");

    createCrew("Support Crew Bravo", "blue", "white",
        [-14,-14,0], "ready");

    // =========================================
    // TOW TRACTOR
    // =========================================

    function createTowTractor(name, position, rotation = 0) {

        const p = [

            box(name + " chassis", [2.2,1.15,0.40],
                [0,0,0.48], "vehicle"),

            box(name + " engine", [0.85,1.05,0.42],
                [0.65,0,0.79], "vehicleLight"),

            box(name + " cab", [0.78,0.95,0.60],
                [-0.50,0,0.94], "vehicleDark"),

            box(name + " windshield", [0.04,0.75,0.39],
                [-0.08,0,0.99], "glass"),

            box(name + " roof", [0.83,1.02,0.12],
                [-0.51,0,1.31], "vehicleLight"),

            box(name + " coupling", [0.55,0.28,0.15],
                [1.34,0,0.38], "silver"),

            oval(name + " wheel FL", [0.20,0.23,0.32],
                [0.65,-0.62,0.28], "rubber"),

            oval(name + " wheel FR", [0.20,0.23,0.32],
                [0.65,0.62,0.28], "rubber"),

            oval(name + " wheel RL", [0.20,0.23,0.32],
                [-0.75,-0.62,0.28], "rubber"),

            oval(name + " wheel RR", [0.20,0.23,0.32],
                [-0.75,0.62,0.28], "rubber")
        ];

        return addObject(name, p, position, rotation);
    }

    // =========================================
    // EQUIPMENT CART
    // =========================================

    function createCart(name, position, rotation = 0) {

        const p = [

            box(name + " platform", [1.45,0.95,0.22],
                [0,0,0.42], "vehicle"),

            box(name + " cargo", [0.75,0.72,0.48],
                [-0.05,0,0.76], "vehicleLight"),

            box(name + " front rail", [0.06,0.95,0.48],
                [0.67,0,0.65], "silver"),

            box(name + " rear rail", [0.06,0.95,0.48],
                [-0.67,0,0.65], "silver"),

            oval(name + " wheel FL", [0.13,0.16,0.23],
                [0.48,-0.49,0.20], "rubber"),

            oval(name + " wheel FR", [0.13,0.16,0.23],
                [0.48,0.49,0.20], "rubber"),

            oval(name + " wheel RL", [0.13,0.16,0.23],
                [-0.48,-0.49,0.20], "rubber"),

            oval(name + " wheel RR", [0.13,0.16,0.23],
                [-0.48,0.49,0.20], "rubber")
        ];

        return addObject(name, p, position, rotation);
    }

    // =========================================
    // RESCUE TRUCK
    // =========================================

    function createRescueTruck(name, position, rotation = 0) {

        const p = [

            box(name + " chassis", [3.1,1.35,0.42],
                [0,0,0.48], "rescue"),

            box(name + " cab", [1.05,1.28,1.05],
                [0.92,0,1.13], "rescueLight"),

            box(name + " windshield", [0.04,1.00,0.57],
                [1.46,0,1.20], "glass"),

            box(name + " equipment body", [1.55,1.30,1.05],
                [-0.72,0,1.12], "rescue"),

            box(name + " compartment", [0.90,0.045,0.63],
                [-0.72,-0.67,1.13], "rescueLight"),

            box(name + " light bar", [0.14,1.05,0.13],
                [0.90,0,1.72], "blue"),

            oval(name + " wheel FL", [0.25,0.23,0.37],
                [1.00,-0.73,0.28], "rubber"),

            oval(name + " wheel FR", [0.25,0.23,0.37],
                [1.00,0.73,0.28], "rubber"),

            oval(name + " wheel RL", [0.25,0.23,0.37],
                [-1.05,-0.73,0.28], "rubber"),

            oval(name + " wheel RR", [0.25,0.23,0.37],
                [-1.05,0.73,0.28], "rubber")
        ];

        return addObject(name, p, position, rotation);
    }

    // =========================================
    // MAINTENANCE VAN
    // =========================================

    function createVan(name, position, rotation = 0) {

        const p = [

            box(name + " chassis", [2.8,1.35,0.35],
                [0,0,0.42], "vehicleDark"),

            box(name + " body", [2.55,1.28,1.05],
                [0,0,1.02], "white"),

            box(name + " front window", [0.04,1.05,0.55],
                [1.29,0,1.16], "glass"),

            box(name + " side window", [0.85,0.04,0.45],
                [0.55,-0.65,1.28], "glass"),

            box(name + " side stripe", [1.65,0.035,0.15],
                [-0.12,-0.66,0.85], "blue"),

            box(name + " roof equipment", [0.55,0.65,0.15],
                [-0.45,0,1.62], "silver"),

            oval(name + " wheel FL", [0.23,0.22,0.34],
                [0.88,-0.69,0.28], "rubber"),

            oval(name + " wheel FR", [0.23,0.22,0.34],
                [0.88,0.69,0.28], "rubber"),

            oval(name + " wheel RL", [0.23,0.22,0.34],
                [-0.90,-0.69,0.28], "rubber"),

            oval(name + " wheel RR", [0.23,0.22,0.34],
                [-0.90,0.69,0.28], "rubber")
        ];

        return addObject(name, p, position, rotation);
    }

    // =========================================
    // ISLAND-SIDE VEHICLE PARKING
    //
    // Moved much farther away from the
    // catapult and aircraft approach corridor.
    // =========================================

    const vehicles = [];

    vehicles.push(
        createTowTractor(
            "Tow Tractor 1",
            [4,-38,0],
            Math.PI
        )
    );

    vehicles.push(
        createTowTractor(
            "Tow Tractor 2",
            [10,-43,0],
            Math.PI
        )
    );

    vehicles.push(
        createCart(
            "Equipment Cart 1",
            [-1,-40,0],
            Math.PI
        )
    );

    vehicles.push(
        createCart(
            "Equipment Cart 2",
            [-4,-44,0],
            Math.PI
        )
    );

    vehicles.push(
        createRescueTruck(
            "Flight Deck Rescue",
            [15,-48,0],
            Math.PI
        )
    );

    vehicles.push(
        createVan(
            "Maintenance Vehicle",
            [-9,-47,0],
            Math.PI
        )
    );

    // =========================================
    // CONTROL PANEL
    // =========================================

    let sceneVisible = true;

    const panel = document.createElement("div");

    panel.style.cssText = `
        position:fixed;
        top:330px;
        right:20px;
        width:245px;
        padding:14px;
        background:rgba(15,20,27,.96);
        color:white;
        border:1px solid #78838c;
        border-radius:8px;
        z-index:999998;
        font-family:Arial,sans-serif;
        box-shadow:0 5px 22px #0009;
    `;

    panel.innerHTML = `
        <div style="font-size:17px;font-weight:bold">
            FLIGHT DECK LIFE
        </div>

        <div style="font-size:10px;color:#9daab5;margin:4px 0 12px">
            ISLAND-SIDE SUPPORT AREA
        </div>

        <div id="lifeStatus"
             style="font-size:12px;color:#7fc58b;font-weight:bold;margin-bottom:10px">
            DECK SCENE: ACTIVE
        </div>

        <button id="lifeToggle">
            HIDE DECK SCENE
        </button>

        <div style="font-size:10px;color:#84909a;margin-top:12px">
            ${crew.length} CREW MEMBERS
            <br>
            ${vehicles.length} SUPPORT VEHICLES
            <br>
            LAUNCH CORRIDOR: CLEAR
            <br>
            FLIGHT DECK LIFE v0.3.0
        </div>
    `;

    const toggle = panel.querySelector("#lifeToggle");

    toggle.style.cssText = `
        width:100%;
        padding:11px;
        background:#303c48;
        color:white;
        border:1px solid #687888;
        border-radius:5px;
        cursor:pointer;
        font-size:11px;
        font-weight:bold;
    `;

    toggle.addEventListener("click", () => {

        sceneVisible = !sceneVisible;

        window.carrierLifePrimitives.forEach(p => {
            p.show = sceneVisible;
        });

        panel.querySelector("#lifeStatus").textContent =
            sceneVisible ? "DECK SCENE: ACTIVE" : "DECK SCENE: HIDDEN";

        panel.querySelector("#lifeStatus").style.color =
            sceneVisible ? "#7fc58b" : "#d9a65b";

        toggle.textContent =
            sceneVisible ? "HIDE DECK SCENE" : "SHOW DECK SCENE";

        viewer.scene.requestRender();
    });

    document.body.appendChild(panel);
    window.carrierLifePanel = panel;

    // =========================================
    // RENDER LOOP
    // =========================================

    function animate() {
        viewer.scene.requestRender();
        window.carrierLifeRAF = requestAnimationFrame(animate);
    }

    window.carrierLifeRAF = requestAnimationFrame(animate);

    // =========================================
    // DEBUG
    // =========================================

    console.log("[Flight Deck Life] v0.3.0 loaded.");
    console.log("Crew:", crew.length);
    console.log("Vehicles:", vehicles.length);
    console.log("Primitives:", window.carrierLifePrimitives.length);
    console.log("Vehicle parking: island side");

 })();
