import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import boundaries from "eslint-plugin-boundaries";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    plugins: {
      boundaries,
    },
    settings: {
      "import/resolver": {
        typescript: {
          alwaysTryTypes: true,
          project: "./tsconfig.json",
        },
      },
      "boundaries/elements": [
        {
          type: "app",
          pattern: "src/app",
          partialMatch: false,
        },
        {
          type: "feature",
          pattern: "src/features/*",
          partialMatch: false,
          capture: ["featureName"],
        },
        {
          type: "components",
          pattern: "src/components",
          partialMatch: false,
        },
        {
          type: "hooks",
          pattern: "src/hooks",
          partialMatch: false,
        },
        {
          type: "lib",
          pattern: "src/lib",
          partialMatch: false,
        },
      ],
    },
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          policies: [
            {
              from: { element: { type: "app" } },
              allow: [
                {
                  to: {
                    element: {
                      types: ["app", "feature", "components", "hooks", "lib"],
                    },
                  },
                },
              ],
            },
            {
              from: { element: { type: "feature" } },
              allow: [
                {
                  to: {
                    element: {
                      type: "feature",
                      captured: {
                        featureName: "{{ from.element.captured.featureName }}",
                      },
                    },
                  },
                },
                {
                  to: {
                    element: {
                      types: ["components", "hooks", "lib"],
                    },
                  },
                },
              ],
            },
            {
              from: { element: { type: "components" } },
              allow: [
                {
                  to: {
                    element: {
                      types: ["components", "hooks", "lib"],
                    },
                  },
                },
              ],
            },
            {
              from: { element: { type: "hooks" } },
              allow: [
                {
                  to: {
                    element: {
                      types: ["hooks", "lib"],
                    },
                  },
                },
              ],
            },
            {
              from: { element: { type: "lib" } },
              allow: [
                {
                  to: {
                    element: {
                      type: "lib",
                    },
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
