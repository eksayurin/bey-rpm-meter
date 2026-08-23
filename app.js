const SERVICE_UUID =
    "55c40000-f8eb-11ec-b939-0242ac120002";

const NOTIFY_UUID =
    "55c4f002-f8eb-11ec-b939-0242ac120002";

let device = null;
let server = null;
let characteristic = null;

const connectButton =
    document.getElementById("connectButton");

const status =
    document.getElementById("status");

const log =
    document.getElementById("log");


function addLog(message) {

    log.textContent += "\n" + message;

    log.scrollTop = log.scrollHeight;
}


function bytesToHex(dataView) {

    const bytes = new Uint8Array(
        dataView.buffer,
        dataView.byteOffset,
        dataView.byteLength
    );

    return Array.from(bytes)
        .map(byte => byte.toString(16).padStart(2, "0").toUpperCase())
        .join(" ");
}


async function connectBattlePass() {

    try {

        addLog("Checking Web Bluetooth...");

        if (!navigator.bluetooth) {
            addLog("Web Bluetooth is NOT available.");
            return;
        }

        addLog("Web Bluetooth is available.");

        addLog("Requesting Battle Pass...");

        device = await navigator.bluetooth.requestDevice({

            filters: [
                {
                    name: "BEYBLADE_TOOL001"
                }
            ],

            optionalServices: [
                SERVICE_UUID
            ]

        });

        addLog("Device selected: " + device.name);

        device.addEventListener(
            "gattserverdisconnected",
            disconnect
        );

        addLog("Connecting...");

        server = await device.gatt.connect();

        addLog("GATT connected.");

        const service =
            await server.getPrimaryService(SERVICE_UUID);

        addLog("Service found.");

        characteristic =
            await service.getCharacteristic(NOTIFY_UUID);

        addLog("Notify characteristic found.");

        await characteristic.startNotifications();

        characteristic.addEventListener(
            "characteristicvaluechanged",
            handleNotification
        );

        status.textContent =
            "● Connected: " + device.name;

        connectButton.textContent =
            "DISCONNECT";

        addLog("Notifications enabled.");

        addLog("Ready for launch.");

    } catch (error) {

        console.error(error);

        addLog("ERROR: " + error.message);

    }
}


function handleNotification(event) {

    const value =
        event.target.value;

    const hex =
        bytesToHex(value);

    addLog(hex);

    console.log("BLE:", hex);
}


function disconnect() {

    status.textContent =
        "● Disconnected";

    connectButton.textContent =
        "CONNECT BATTLE PASS";

    addLog("Battle Pass disconnected.");
}


connectButton.addEventListener(
    "click",
    async () => {

        if (
            device &&
            device.gatt &&
            device.gatt.connected
        ) {

            device.gatt.disconnect();

        } else {

            await connectBattlePass();

        }

    }
);