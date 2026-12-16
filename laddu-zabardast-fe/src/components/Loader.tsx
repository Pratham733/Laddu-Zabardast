import Box from "@mui/material/Box";
import React from 'react';

const Loader = () => {
  return (
    <Box sx={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center" }}>
      <Box sx={{
        height: "8rem",
        width: "8rem",
        animation: "spin 1s linear infinite",
        borderRadius: "9999px",
        borderTopWidth: "4px",
        borderColor: "rgb(59 130 246)",
      }}></Box>
    </Box>
  );
};

export default Loader;
