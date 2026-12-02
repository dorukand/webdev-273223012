const readline = require("readline");
const fs = require("fs");
const path = require("path");
const lectures = JSON.parse(
    fs.readFileSync(path.join(__dirname, "lectures.json"), "utf8")
);
const rl = readline.createInterface({
    input: process.stdin
});

rl.on("line", (line) => {
    console.error("got: " + line);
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
        tools: [lectureTool, listTool]
    }
};

console.log(JSON.stringify(response));
}
else if (message.method === "tools/call") {
    const toolName = message.params.name;

    if (toolName === "find_lecture") {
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