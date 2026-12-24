"use client";
import { Component, type ReactNode } from "react";

/**
 * The answer as plain text when its view fails to draw it: a query already
 * paid for is never lost to an error of the page. The next answer is tried
 * in the view again.
 */
export class Drawn extends Component<{ data: unknown; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(before: { data: unknown }) {
    if (this.state.failed && before.data !== this.props.data) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <pre className="json mono">{JSON.stringify(this.props.data, null, 2)}</pre>;
  }
}
