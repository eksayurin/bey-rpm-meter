// ============================================================
// BEY RPM METER
// BLE packet logger / analyzer
// ============================================================

// ------------------------------------------------------------
// BLE UUIDs
// ------------------------------------------------------------

const SERVICE_UUID =
    "55c40000-f8eb-11ec-b939-0242ac120002";

const NOTIFY_UUID =
    "55c4f002-f8eb-11ec-b939-0242ac120002";


// ------------------------------------------------------------
// Bluetooth state
// ------------------------------------------------------------

let device = null;
let server = null;
let service = null;
let characteristic = null;


// ------------------------------------------------------------
// Launch / timing state
// ------------------------------------------------------------

let launchStartTime = null;
let packetCount = 0;


// ------------------------------------------------------------
// Get HTML elements
// ------------------------------------------------------------

const connectButton =
    document.getElementById("connectButton");

const status =
    document.getElementById("status");

const log =
    document.getElementById("log");


// ------------------------------------------------------------
// Utility: add message to debug log
// ------------------------------------------------------------

function addLog(message) {

    if (!log) {
        console.log(message);
        return;
    }

    log.textContent += message + "\n";

    // Automatically scroll to newest message
    log.scrollTop = log.scrollHeight;
}


// ------------------------------------------------------------
// Convert DataView / bytes to HEX
// ------------------------------------------------------------

function bytesToHex(dataView) {

    const bytes = new Uint8Array(
        dataView.buffer,
        dataView.byteOffset,
        dataView.byteLength
    );

    return Array.from(bytes)
        .map(byte =>
            byte
                .toString(16)
                .padStart(2, "0")
                .toUpperCase()
        )
        .join(" ");
}


// ------------------------------------------------------------
// Decode bytes as little-endian unsigned 16-bit integers
//
// Example:
//
// DF C2 -> 0xC2DF -> 49887
// 5C 01 -> 0x015C -> 348
// ------------------------------------------------------------

function decodeUInt16LE(bytes) {

    const values = [];

    // Start at byte 1 because byte 0 is packet type
    for (let i = 1; i + 1 < bytes.length; i += 2) {

        const value =
            bytes[i] |
            (bytes[i + 1] << 8);

        values.push(value);
    }

    return values;
}


// ------------------------------------------------------------
// Format decoded values
// ------------------------------------------------------------

function formatDecodedValues(values) {

    if (values.length === 0) {
        return "(no 16-bit values)";
    }

    return values
        .map((value, index) =>
            `    ${index + 1}: ${value}`
        )
        .join("\n");
}


// ------------------------------------------------------------
// BLE notification handler
//
// This runs EVERY TIME the Battle Pass sends data.
// ------------------------------------------------------------

function handleNotification(event) {

    packetCount++;

    const dataView = event.target.value;

    // Convert BLE DataView to Uint8Array
    const bytes = new Uint8Array(
        dataView.buffer,
        dataView.byteOffset,
        dataView.byteLength
    );


    // --------------------------------------------------------
    // Packet type
    // --------------------------------------------------------

    const packetType =
        bytes[0]
            .toString(16)
            .padStart(2, "0")
            .toUpperCase();


    // --------------------------------------------------------
    // Raw HEX
    // --------------------------------------------------------

    const hex =
        bytesToHex(dataView);


    // --------------------------------------------------------
    // Timestamp
    // --------------------------------------------------------

    const now =
        performance.now();


    // --------------------------------------------------------
    // Detect beginning of a packet sequence
    //
    // For now we use A0 as our reference point.
    // We will improve this later when we understand
    // the protocol better.
    // --------------------------------------------------------

    if (
        packetType === "A0" &&
        launchStartTime === null
    ) {
        launchStartTime = now;

        addLog("");
        addLog("========== NEW SEQUENCE ==========");
    }


    // Calculate elapsed time
    let elapsed = 0;

    if (launchStartTime !== null) {
        elapsed =
            now - launchStartTime;
    }


    // --------------------------------------------------------
    // Decode 16-bit values
    // --------------------------------------------------------

    const values =
        decodeUInt16LE(bytes);


    // --------------------------------------------------------
    // Display packet
    // --------------------------------------------------------

    addLog(
        `[${elapsed.toFixed(2)} ms] #${packetCount} ${packetType}`
    );

    addLog(
        `  HEX: ${hex}`
    );


    // Only show decoded values for packets
    // containing enough data.

    if (values.length > 0) {

        addLog(
            "  UInt16 LE:"
        );

        addLog(
            formatDecodedValues(values)
        );
    }


    addLog("");


    // --------------------------------------------------------
    // Also print structured data to browser console
    // --------------------------------------------------------

    console.log({
        packetNumber: packetCount,
        timestamp: elapsed,
        type: packetType,
        hex: hex,
        uint16LE: values
    });
}


// ------------------------------------------------------------
// Connect to Battle Pass
// ------------------------------------------------------------

async function connectBattlePass() {

    try {

        addLog("");
        addLog("Checking Web Bluetooth...");


        // ----------------------------------------------------
        // Check browser support
        // ----------------------------------------------------

        if (!navigator.bluetooth) {

            addLog(
                "ERROR: Web Bluetooth is NOT available."
            );

            status.textContent =
                "● Web Bluetooth unavailable";

            return;
        }


        addLog(
            "Web Bluetooth is available."
        );


        // ----------------------------------------------------
        // Ask user to select BLE device
        //
        // acceptAllDevices is intentional for development.
        // It lets us see the device even if its advertised
        // name changes.
        // ----------------------------------------------------

        addLog(
            "Requesting Battle Pass..."
        );


        device =
            await navigator.bluetooth.requestDevice({

                acceptAllDevices: true,

                optionalServices: [
                    SERVICE_UUID
                ]

            });


        addLog(
            `Device selected: ${device.name || "(unknown)"}`
        );


        // ----------------------------------------------------
        // Listen for disconnection
        // ----------------------------------------------------

        device.addEventListener(
            "gattserverdisconnected",
            handleDisconnect
        );


        // ----------------------------------------------------
        // Connect to GATT server
        // ----------------------------------------------------

        addLog(
            "Connecting..."
        );


        server =
            await device.gatt.connect();


        addLog(
            "GATT connected."
        );


        // ----------------------------------------------------
        // Get primary service
        // ----------------------------------------------------

        service =
            await server.getPrimaryService(
                SERVICE_UUID
            );


        addLog(
            "Service found."
        );


        // ----------------------------------------------------
        // Get notification characteristic
        // ----------------------------------------------------

        characteristic =
            await service.getCharacteristic(
                NOTIFY_UUID
            );


        addLog(
            "Notify characteristic found."
        );


        // ----------------------------------------------------
        // Register notification event handler
        // ----------------------------------------------------

        characteristic.addEventListener(
            "characteristicvaluechanged",
            handleNotification
        );


        // ----------------------------------------------------
        // Start BLE notifications
        // ----------------------------------------------------

        await characteristic.startNotifications();


        addLog(
            "Notifications enabled."
        );


        addLog(
            "Ready for launch."
        );


        status.textContent =
            `● Connected: ${device.name || "Battle Pass"}`;


        // Reset counters
        packetCount = 0;
        launchStartTime = null;


    } catch (error) {

        console.error(error);

        addLog(
            `ERROR: ${error.message}`
        );


        status.textContent =
            "● Connection failed";
    }
}


// ------------------------------------------------------------
// Handle BLE disconnect
// ------------------------------------------------------------

function handleDisconnect() {

    addLog("");
    addLog(
        "Battle Pass disconnected."
    );


    status.textContent =
        "● Disconnected";


    device = null;
    server = null;
    service = null;
    characteristic = null;


    launchStartTime = null;
}


// ------------------------------------------------------------
// Connect button
// ------------------------------------------------------------

if (connectButton) {

    connectButton.addEventListener(
        "click",
        connectBattlePass
    );

}