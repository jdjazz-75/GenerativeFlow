"""Settings of the CAD kernel (OpenCASCADE)."""

from nanocct.Message import Message, Message_PrinterOStream


def silence_kernel() -> None:
    """Stop the kernel from printing. A click in the console would block it, and the process with it."""
    Message.DefaultMessenger_s().RemovePrinters(Message_PrinterOStream.get_type_descriptor_s())
