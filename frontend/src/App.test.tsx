import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import App from "./App";

describe("Eventra application", () => {
    it("renders the Eventra application identity", () => {
        render(<App />);

        expect(
            screen.getByRole("heading", {
                name: "Eventra"
            })
        ).toBeInTheDocument();
    });
});
