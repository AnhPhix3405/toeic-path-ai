import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { MarkdownContent } from "@/components/common/markdown-content";

describe("MarkdownContent", () => {
  it("renders bold text, GFM tables with bold cells, and preserves TOEIC blanks", () => {
    const md = [
      "**Local Barbershop Wins State Competition**",
      "",
      "Pat and Kenny's Barbershop, --(131)-- at 3949 Grand Street, is _____.",
      "",
      "| Time | Tour | Price |",
      "| :--- | :---: | ---: |",
      "| **9 A.M.** | Fishing Expedition | $45 |",
      "| 10 A.M. | Whale Watching | **$60** |",
    ].join("\n");

    const { container } = render(<MarkdownContent content={md} />);

    // Bold title
    const strongTitle = screen.getByText(
      "Local Barbershop Wins State Competition"
    );
    expect(strongTitle.tagName).toBe("STRONG");

    // TOEIC blanks preserved verbatim
    expect(
      screen.getByText(/--\(131\)-- at 3949 Grand Street, is _____\./)
    ).toBeInTheDocument();

    // Table rendered with 3 headers and 2 body rows
    const table = container.querySelector("table");
    expect(table).not.toBeNull();
    expect(table?.querySelectorAll("thead th")).toHaveLength(3);
    expect(table?.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(screen.getByText("9 A.M.").tagName).toBe("STRONG");
    expect(screen.getByText("$60").tagName).toBe("STRONG");
  });

  it("renders <div align=\"center\"> blocks centered without exposing raw HTML tags", () => {
    const md = [
      "**City of Abilene Administrative Building**",
      "",
      '<div align="center">',
      "First-Floor Directory:",
      "</div>",
      '<div align="center">',
      "IT Services – Room 100",
      "</div>",
      '<center>**Wastewater – Room 103**</center>',
    ].join("\n");

    const { container } = render(<MarkdownContent content={md} />);

    expect(container.textContent).not.toContain("<div");
    expect(container.textContent).not.toContain("</div>");
    expect(container.textContent).not.toContain("<center>");

    const directoryEl = screen.getByText("First-Floor Directory:");
    expect(directoryEl.closest(".text-center")).not.toBeNull();

    const room100El = screen.getByText("IT Services – Room 100");
    expect(room100El.closest(".text-center")).not.toBeNull();

    const room103El = screen.getByText("Wastewater – Room 103");
    expect(room103El.tagName).toBe("STRONG");
    expect(room103El.closest(".text-center")).not.toBeNull();
  });
});
