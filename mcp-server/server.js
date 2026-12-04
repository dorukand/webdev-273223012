process.env.DOTENV_CONFIG_QUIET = "true";
const readline = require("readline");
const fs = require("fs");
const path = require("path");
const lectures = JSON.parse(
    fs.readFileSync(path.join(__dirname, "lectures.json"), "utf8")
);
async function getAuthenticatedUser() {
    const email = process.env.MCP_USER_EMAIL;
    const password = process.env.MCP_USER_PASSWORD;

    if (!email || !password) {
        throw new Error("MCP authentication required");
    }

    const { authenticateUser } = await import(
        "../src/services/authService.js"
    );

    return await authenticateUser(email, password);
}
const rl = readline.createInterface({
    input: process.stdin
});

rl.on("line", async (line) => {
    const message = JSON.parse(line);
   if (message.method === "initialize") {
    const response = {
        jsonrpc: "2.0",
        id: message.id,
        result: {
            protocolVersion: message.params.protocolVersion,
            capabilities: {
                tools: {}
            },
            serverInfo: {
                name: "lectures",
                version: "0.1.0"
            }
        }
    };

    console.log(JSON.stringify(response));
}
else if (message.method === "tools/list") {


const lectureTool = {
    name: "find_lecture",
    description: "Find a course lecture by its number and return its title and topics. Use when asked about a specific lecture.",
    inputSchema: {
        type: "object",
        properties: {
            number: {
                type: "integer",
                description: "Lecture number from 1 to 12"
            }
        },
        required: ["number"]
    }
};
const listTool = {
    name: "list_lectures",
    description: "List all available course lectures and their titles. Use when asked which lectures are available.",
    inputSchema: {
        type: "object",
        properties: {}
    }
};
const response = {
    jsonrpc: "2.0",
    id: message.id,
    result: {
        tools: [
    lectureTool,
    listTool,
    {
        name: "upcoming_events",
        description: "List upcoming club events.",
        inputSchema: {
            type: "object",
            properties: {}
        }
    },
    {
        name: "my_registrations",
        description: "List the authenticated student's registrations.",
        inputSchema: {
            type: "object",
            properties: {}
        }
    },
    {
        name: "register_event",
        description: "Register the authenticated student for an event.",
        inputSchema: {
            type: "object",
            properties: {
                eventId: {
                    type: "integer",
                    minimum: 1,
                    maximum: 2147483647
                }
            },
            required: ["eventId"]
        }
    }
]
    }
};

console.log(JSON.stringify(response));
}
else if (message.method === "tools/call") {
    const toolName = message.params.name;

    if (["upcoming_events", "my_registrations", "register_event"].includes(toolName)) {
    try {
        const user = await getAuthenticatedUser();

        const {
            listUpcomingEvents,
            listMyRegistrations,
            registerForEvent
        } = await import("../src/services/eventService.js");

        let result;

        if (toolName === "upcoming_events") {
            result = await listUpcomingEvents(user.id);
        }
        else if (toolName === "my_registrations") {
            result = await listMyRegistrations(user.id);
        }
        else {
            const eventId = message.params.arguments?.eventId;

            if (!Number.isInteger(eventId) ||
                eventId < 1 || eventId > 2147483647) {
                throw new Error("Invalid event ID");
            }

            result = await registerForEvent(user.id, eventId);
        }

        console.log(JSON.stringify({
            jsonrpc: "2.0",
            id: message.id,
            result: {
                content: [{
                    type: "text",
                    text: JSON.stringify(result)
                }]
            }
        }));
    } catch (err) {
        console.log(JSON.stringify({
            jsonrpc: "2.0",
            id: message.id,
            result: {
                content: [{
                    type: "text",
                    text: err.code || "Authentication or operation failed"
                }],
                isError: true
            }
        }));
    }
}
else if (toolName === "find_lecture") {
        const lectureNumber = message.params.arguments.number;

        const lecture = lectures.find(
            item => item.number === lectureNumber
        );

        if (lecture) {
            const response = {
                jsonrpc: "2.0",
                id: message.id,
                result: {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify(lecture)
                        }
                    ]
                }
            };

            console.log(JSON.stringify(response));
        }
        else {
    const response = {
        jsonrpc: "2.0",
        id: message.id,
        result: {
            content: [
                {
                    type: "text",
                    text: "Lecture not found"
                }
            ],
            isError: true
        }
    };

    console.log(JSON.stringify(response));
}
    }
    else {
    const response = {
        jsonrpc: "2.0",
        id: message.id,
        error: {
            code: -32602,
            message: "Unknown tool"
        }
    };

    console.log(JSON.stringify(response));
}
}
  else if (
    message.method !== "notifications/initialized" &&
    message.id !== undefined
  ) {
    const response = {
      jsonrpc: "2.0",
      id: message.id,
      error: {
        code: -32601,
        message: "Method not found"
      }
    };

    console.log(JSON.stringify(response));
  }
});